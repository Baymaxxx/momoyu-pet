use super::*;
use serde_json::json;

impl HotUpdateState {
    fn block(&mut self, version: &str, reason: &str) {
        if !self.blacklisted_versions.iter().any(|v| v == version) {
            self.blacklisted_versions.push(version.into());
        }
        self.record(version, reason);
    }

    pub(super) fn rollback(&mut self, version: &str, reason: &str) {
        self.block(version, reason);
        self.active_version = None;
        self.previous_good_version = None;
        self.pending_version = None;
        self.pending_boot_attempts = 0;
    }
}

impl HotUpdateRuntime {
    pub fn start_events(&self, manager: crate::social::SocialManager) {
        let _ = self.events.set(diagnostics::start(manager));
        let g = self.inner.lock().unwrap();
        if let (Some(v), Some(entry)) = (&g.last_rolled_back_from, g.state.incidents.last()) {
            self.send_event("hot_update_rollback", v, json!({"reason":entry.reason}));
        }
    }

    pub(super) fn send_event(&self, name: &str, version: &str, props: serde_json::Value) {
        if let Some(tx) = self.events.get() {
            let _ = tx.try_send(diagnostics::event(name, version, props));
        }
    }

    pub(super) fn record_error(&self, reason: &str) {
        let mut g = self.inner.lock().unwrap();
        let v = g.state.active_version.clone().unwrap_or_default();
        g.state.record(&v, reason);
        let _ = save_state_to(&self.root, &g.state);
    }

    pub fn copy_diagnostics(&self, app: &AppHandle) -> Result<(), String> {
        let text = self.inner.lock().unwrap().state.summary();
        diagnostics::copy(app, &text)
    }

    pub fn set_menu_ready(&self, app: &AppHandle, ready: bool) {
        self.inner.lock().unwrap().menu_ready = ready;
        crate::tray::sync_recovery_menu(app);
    }

    pub fn needs_native_menu(&self) -> bool {
        let g = self.inner.lock().unwrap();
        !g.menu_ready || g.boot.is_some()
    }

    pub fn confirm_healthy(&self) -> HotUpdateStatus {
        let mut g = self.inner.lock().unwrap();
        // Never let a heartbeat from a built-in page promote a staged download.
        if let (Some(start), Some(v)) = (g.boot.take(), g.state.active_version.clone()) {
            g.state.previous_good_version = Some(v.clone());
            g.state.pending_version = None;
            g.state.pending_boot_attempts = 0;
            if save_state_to(&self.root, &g.state).is_err() {
                g.state.record(&v, "persist");
            }
            self.send_event(
                "hot_update_boot_ok",
                &v,
                json!({"boot_ms": start.elapsed().as_millis() as u64}),
            );
        }
        drop(g);
        self.status()
    }

    pub fn activate_staged(&self) -> Result<HotUpdateStatus, String> {
        if !self.web_ota_allowed {
            return Err("商店版已关闭前端代码热更新".into());
        }
        let mut g = self.inner.lock().unwrap();
        let v = g.staged_version.clone().ok_or("当前没有待生效的热更新包")?;
        let dir = slot_dir_for(&self.root, &v);
        if self.root.join("slots").is_symlink() || gate::validate(&dir, &[]).is_err() {
            if !self.root.join("slots").is_symlink() {
                let _ = fs::remove_dir_all(dir);
            }
            self.reject_candidate(&mut g, &v);
            return Err("热更新槽位缺少资源，已拒绝挂载".into());
        }
        let mut state = g.state.clone();
        state.active_version = Some(v.clone());
        state.pending_version = Some(v);
        state.pending_boot_attempts = 1;
        save_state_to(&self.root, &state)?;
        g.state = state;
        g.staged_version = None;
        g.menu_ready = false;
        g.boot = Some(Instant::now());
        g.epoch += 1;
        *self.active_dir.write().unwrap() = Some(dir);
        drop(g);
        Ok(self.status())
    }

    pub(super) fn reject_candidate(&self, g: &mut HotRuntimeInner, v: &str) {
        if g.state.pending_version.as_deref() == Some(v) {
            g.state.pending_version = None;
            g.staged_version = None;
        }
        g.state.block(v, "premount_missing_asset");
        g.last_rolled_back_from = Some(v.to_string());
        let _ = save_state_to(&self.root, &g.state);
        self.send_event(
            "hot_update_rollback",
            v,
            json!({"reason":"premount_missing_asset"}),
        );
    }

    fn unmount(&self, g: &mut HotRuntimeInner) {
        g.boot = None;
        g.epoch += 1;
        g.menu_ready = false;
        g.staged_version = None;
        g.state.active_version = None;
        g.state.previous_good_version = None;
        g.state.pending_version = None;
        g.state.pending_boot_attempts = 0;
        *self.active_dir.write().unwrap() = None;
    }

    fn rollback(&self, g: &mut HotRuntimeInner, versions: Vec<String>, reason: &str) {
        self.unmount(g);
        for v in versions {
            g.state.block(&v, reason);
            self.send_event("hot_update_rollback", &v, json!({"reason":reason}));
            g.last_rolled_back_from = Some(v);
        }
        g.last_error = Some(reason.into());
        let _ = save_state_to(&self.root, &g.state);
    }

    pub(super) fn disable_revoked(&self, disabled: &[String]) -> bool {
        let mut g = self.inner.lock().unwrap();
        let mut hits: Vec<_> = [&g.state.active_version, &g.state.pending_version]
            .into_iter()
            .flatten()
            .filter(|v| disabled.contains(v))
            .cloned()
            .collect();
        hits.dedup();
        if hits.is_empty() {
            return false;
        }
        self.rollback(&mut g, hits, "disabled_version");
        true
    }

    // The launch instant identifies a single mount. A late timer cannot undo
    // a confirmation, clear a subsequent slot, or blacklist a staged download.
    pub(super) fn expire(&self, start: Instant) -> bool {
        let mut g = self.inner.lock().unwrap();
        if g.boot != Some(start) {
            return false;
        }
        let Some(v) = g.state.active_version.clone() else {
            return false;
        };
        self.rollback(&mut g, vec![v], "watchdog_timeout");
        true
    }

    pub fn arm_watchdog(self: &Arc<Self>, app: &AppHandle) {
        let Some(start) = self.inner.lock().unwrap().boot else {
            return;
        };
        let delay = std::env::var("MOMOYU_HOT_UPDATE_WATCHDOG_MS")
            .ok()
            .and_then(|x| x.parse::<u64>().ok())
            .unwrap_or(12_000)
            .clamp(100, 120_000);
        let rt = self.clone();
        let handle = app.clone();
        let result = std::thread::Builder::new()
            .name("momoyu-boot-watchdog".into())
            .spawn(move || {
                std::thread::sleep(Duration::from_millis(delay));
                if rt.expire(start) {
                    reload_webviews_after_hot_apply(&handle);
                }
            });
        if result.is_err() && self.expire(start) {
            reload_webviews_after_hot_apply(app);
        }
    }

    pub fn reset_to_builtin(&self) -> HotUpdateStatus {
        let mut g = self.inner.lock().unwrap();
        self.unmount(&mut g);
        let _ = save_state_to(&self.root, &g.state);
        drop(g);
        self.status()
    }

    pub fn reset_cache(&self) -> Result<(), String> {
        let mut g = self.inner.lock().unwrap();
        self.unmount(&mut g);
        g.state = HotUpdateState::default();
        g.content_pack = None;
        g.last_error = None;
        g.last_rolled_back_from = None;
        // plugin-data, plugins-state and plugins share this directory with
        // Layer B. Never recursively delete the root or user-owned children.
        if self.root.is_symlink() {
            return Err("拒绝清理链接目录".into());
        }
        for name in [
            "state.json",
            "state.json.tmp",
            "content-pack.verified.json",
            "slots",
            "staging",
        ] {
            let path = self.root.join(name);
            let result = if path.is_dir() && !path.is_symlink() {
                fs::remove_dir_all(path)
            } else {
                fs::remove_file(path)
            };
            if let Err(e) = result {
                if e.kind() != std::io::ErrorKind::NotFound {
                    return Err("界面缓存未完全清理".into());
                }
            }
        }
        let _ = fs::remove_dir(&self.root); // Only if empty.
        Ok(())
    }
}
