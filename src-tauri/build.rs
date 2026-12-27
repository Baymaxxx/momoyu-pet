fn main() {
    println!("cargo:rerun-if-env-changed=KUROCAT_YY_THUNKS_OBJ");
    println!("cargo:rerun-if-env-changed=KUROCAT_VC_LTL_LIB");
    println!("cargo:rerun-if-env-changed=KUROCAT_WIN7_OLE32_SHIM_OBJ");
    #[cfg(feature = "win7")]
    {
        if let Ok(vc_ltl) = std::env::var("KUROCAT_VC_LTL_LIB") {
            let trimmed = vc_ltl.trim();
            if !trimmed.is_empty() {
                println!("cargo:rustc-link-search=native={}", trimmed);
            }
        }
        if let Ok(shim) = std::env::var("KUROCAT_WIN7_OLE32_SHIM_OBJ") {
            for part in shim.split(';') {
                let trimmed = part.trim();
                if !trimmed.is_empty() {
                    println!("cargo:rustc-link-arg-bin=KuroCat={}", trimmed);
                }
            }
        }
        if let Ok(obj) = std::env::var("KUROCAT_YY_THUNKS_OBJ") {
            let trimmed = obj.trim();
            if !trimmed.is_empty() {
                println!("cargo:rustc-link-arg-bin=KuroCat={}", trimmed);
                println!("cargo:rustc-link-arg-bin=KuroCat=/SUBSYSTEM:WINDOWS,6.01");
            }
        }
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=native/trackpad.c");
        println!("cargo:rerun-if-changed=native/modifier_mapping.c");
        println!("cargo:rerun-if-changed=native/trash_removals.c");
        println!("cargo:rustc-link-lib=framework=CoreServices");
        cc::Build::new()
            .file("native/trash_removals.c")
            .file("native/modifier_mapping.c")
            .file("native/trackpad.c")
            .compile("kurocat_trackpad");
        println!("cargo:rustc-link-lib=framework=CoreFoundation");
        ensure_macos_purrsor_helper();
    }
    tauri_build::build()
}

fn newest_mtime(path: &std::path::Path) -> std::time::SystemTime {
    let mut latest = std::time::UNIX_EPOCH;
    let Ok(meta) = std::fs::metadata(path) else {
        return latest;
    };
    if meta.is_file() {
        return meta.modified().unwrap_or(latest);
    }
    if let Ok(entries) = std::fs::read_dir(path) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            if name == ".build" || name == ".DS_Store" {
                continue;
            }
            let m = newest_mtime(&entry.path());
            if m > latest {
                latest = m;
            }
        }
    }
    latest
}

fn emit_rerun_tree(dir: &std::path::Path) {
    println!("cargo:rerun-if-changed={}", dir.display());
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                emit_rerun_tree(&path);
            } else {
                println!("cargo:rerun-if-changed={}", path.display());
            }
        }
    }
}

/// Ensures `src-tauri/binaries/MomoyuPurrsor-<rust-triple>` exists and is up to date
/// before `tauri_build::build()` validates `externalBin` from `tauri.macos.conf.json`.
fn ensure_macos_purrsor_helper() {
    use std::path::PathBuf;
    use std::process::Command;

    let manifest_dir = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap());
    let purrsor_dir = manifest_dir.join("native/purrsor");
    let sources_dir = purrsor_dir.join("Sources");
    let pkg_file = purrsor_dir.join("Package.swift");
    let version_file = purrsor_dir.join("VERSION");

    println!("cargo:rerun-if-changed={}", pkg_file.display());
    println!("cargo:rerun-if-changed={}", version_file.display());
    emit_rerun_tree(&sources_dir);

    let (rust_triple, swift_triple, arch_tag) =
        match std::env::var("CARGO_CFG_TARGET_ARCH").unwrap().as_str() {
            "aarch64" => ("aarch64-apple-darwin", "arm64-apple-macosx14.0", "arm64"),
            "x86_64" => ("x86_64-apple-darwin", "x86_64-apple-macosx14.0", "x86_64"),
            other => panic!("unsupported macOS target arch for MomoyuPurrsor: {other}"),
        };

    let binaries_dir = manifest_dir.join("binaries");
    let dest = binaries_dir.join(format!("MomoyuPurrsor-{rust_triple}"));
    let latest_src = newest_mtime(&sources_dir)
        .max(newest_mtime(&pkg_file))
        .max(newest_mtime(&version_file));

    if let Ok(meta) = std::fs::metadata(&dest) {
        if meta.len() > 0 && meta.modified().unwrap_or(std::time::UNIX_EPOCH) >= latest_src {
            ensure_universal_purrsor_lipo(&binaries_dir);
            return;
        }
    }

    std::fs::create_dir_all(&binaries_dir).expect("failed to create src-tauri/binaries");
    let scratch = format!(".build/release-{arch_tag}");
    let status = Command::new("swift")
        .current_dir(&purrsor_dir)
        .args([
            "build",
            "-c",
            "release",
            "--product",
            "Purrsor",
            "--triple",
            swift_triple,
            "--scratch-path",
            &scratch,
        ])
        .status()
        .expect("failed to invoke swift build for MomoyuPurrsor");
    assert!(status.success(), "swift build for MomoyuPurrsor failed");

    let bin_path_out = Command::new("swift")
        .current_dir(&purrsor_dir)
        .args([
            "build",
            "-c",
            "release",
            "--product",
            "Purrsor",
            "--triple",
            swift_triple,
            "--scratch-path",
            &scratch,
            "--show-bin-path",
        ])
        .output()
        .expect("failed to resolve MomoyuPurrsor bin path");
    assert!(
        bin_path_out.status.success(),
        "swift --show-bin-path failed"
    );
    let built = PathBuf::from(String::from_utf8(bin_path_out.stdout).unwrap().trim()).join("Purrsor");
    std::fs::copy(&built, &dest).unwrap_or_else(|e| {
        panic!(
            "failed to copy MomoyuPurrsor helper from {} to {}: {e}",
            built.display(),
            dest.display()
        )
    });
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&dest, std::fs::Permissions::from_mode(0o755));
    }
    ensure_universal_purrsor_lipo(&binaries_dir);
}

/// When both arm64 and x86_64 helpers are present (e.g. during `--target universal-apple-darwin`),
/// create the fat `MomoyuPurrsor-universal-apple-darwin` binary expected by Tauri's universal bundler.
fn ensure_universal_purrsor_lipo(binaries_dir: &std::path::Path) {
    let arm = binaries_dir.join("MomoyuPurrsor-aarch64-apple-darwin");
    let x64 = binaries_dir.join("MomoyuPurrsor-x86_64-apple-darwin");
    if !arm.is_file() || !x64.is_file() {
        return;
    }
    let uni = binaries_dir.join("MomoyuPurrsor-universal-apple-darwin");
    let newest_arch = newest_mtime(&arm).max(newest_mtime(&x64));
    if let Ok(meta) = std::fs::metadata(&uni) {
        if meta.len() > 0 && meta.modified().unwrap_or(std::time::UNIX_EPOCH) >= newest_arch {
            return;
        }
    }
    let status = std::process::Command::new("lipo")
        .arg("-create")
        .arg(&arm)
        .arg(&x64)
        .arg("-output")
        .arg(&uni)
        .status()
        .expect("failed to invoke lipo for MomoyuPurrsor universal binary");
    assert!(status.success(), "lipo failed for MomoyuPurrsor universal binary");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&uni, std::fs::Permissions::from_mode(0o755));
    }
}
