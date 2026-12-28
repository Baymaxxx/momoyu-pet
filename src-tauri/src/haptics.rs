//! Native macOS Force Touch trackpad "purr" haptic feedback engine.
//!
//! - Uses AppKit's `NSHapticFeedbackManager.defaultPerformer.performFeedbackPattern(_:performanceTime:)`
//!   strictly on the main thread (via `MainThreadMarker` or `dispatch_async_f` onto `_dispatch_main_q`).
//! - Uses `NSHapticFeedbackPerformanceTimeNow = 1` (0 = Default, 1 = Now, 2 = DrawCompleted).
//! - Provides 3 restrained cat interaction pulse patterns (`purr_short`, `purr_long`, `boop`) with
//!   atomic cooldown throttling and in-flight sequence deduplication so rapid clicks never stack
//!   into a harsh buzz.
//! - Zero warnings (including zero `dead_code` warnings) and graceful `supported: false` fallback
//!   on Windows / Linux.

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, OnceLock};

#[cfg(any(target_os = "macos", test))]
use std::sync::Mutex;
#[cfg(any(target_os = "macos", test))]
use std::time::{Duration, Instant};

/// Raw AppKit `NSHapticFeedbackPattern` integer values (`NSInteger`).
#[cfg(any(target_os = "macos", test))]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(isize)]
pub enum NativeFeedbackPattern {
    #[allow(dead_code)]
    Generic = 0,
    Alignment = 1,
    LevelChange = 2,
}

/// AppKit `NSHapticFeedbackPerformanceTimeNow = 1` (`NSUInteger`).
/// Per macOS SDK `AppKit/NSHapticFeedback.h`:
/// - `NSHapticFeedbackPerformanceTimeDefault = 0`
/// - `NSHapticFeedbackPerformanceTimeNow = 1`
/// - `NSHapticFeedbackPerformanceTimeDrawCompleted = 2`
#[cfg(any(target_os = "macos", test))]
pub const PERFORMANCE_TIME_NOW: usize = 1;

/// A single timed pulse inside a cat haptic pattern.
#[cfg(any(target_os = "macos", test))]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HapticPulse {
    pub offset_ms: u64,
    pub pattern: NativeFeedbackPattern,
}

/// Supported cat interaction haptic patterns.
#[cfg(any(target_os = "macos", test))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum HapticPattern {
    PurrShort,
    PurrLong,
    Boop,
}

#[cfg(any(target_os = "macos", test))]
pub const PURR_SHORT_PULSES: &[HapticPulse] = &[
    HapticPulse {
        offset_ms: 0,
        pattern: NativeFeedbackPattern::Alignment,
    },
    HapticPulse {
        offset_ms: 70,
        pattern: NativeFeedbackPattern::Alignment,
    },
    HapticPulse {
        offset_ms: 145,
        pattern: NativeFeedbackPattern::Alignment,
    },
];

#[cfg(any(target_os = "macos", test))]
pub const PURR_LONG_PULSES: &[HapticPulse] = &[
    HapticPulse {
        offset_ms: 0,
        pattern: NativeFeedbackPattern::Alignment,
    },
    HapticPulse {
        offset_ms: 75,
        pattern: NativeFeedbackPattern::Alignment,
    },
    HapticPulse {
        offset_ms: 150,
        pattern: NativeFeedbackPattern::Alignment,
    },
    HapticPulse {
        offset_ms: 230,
        pattern: NativeFeedbackPattern::Alignment,
    },
    HapticPulse {
        offset_ms: 310,
        pattern: NativeFeedbackPattern::LevelChange,
    },
];

#[cfg(any(target_os = "macos", test))]
pub const BOOP_PULSES: &[HapticPulse] = &[HapticPulse {
    offset_ms: 0,
    pattern: NativeFeedbackPattern::Alignment,
}];

#[cfg(any(target_os = "macos", test))]
impl HapticPattern {
    pub fn from_name(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "purr_short" => Some(Self::PurrShort),
            "purr_long" => Some(Self::PurrLong),
            "boop" => Some(Self::Boop),
            _ => None,
        }
    }

    #[allow(dead_code)]
    pub fn as_str(self) -> &'static str {
        match self {
            Self::PurrShort => "purr_short",
            Self::PurrLong => "purr_long",
            Self::Boop => "boop",
        }
    }

    pub fn pulses(self) -> &'static [HapticPulse] {
        match self {
            Self::PurrShort => PURR_SHORT_PULSES,
            Self::PurrLong => PURR_LONG_PULSES,
            Self::Boop => BOOP_PULSES,
        }
    }

    pub fn cooldown_ms(self) -> u64 {
        match self {
            Self::PurrShort => 420,
            Self::PurrLong => 700,
            Self::Boop => 180,
        }
    }

    pub fn total_duration_ms(self) -> u64 {
        self.pulses().last().map(|p| p.offset_ms).unwrap_or(0)
    }

    fn slot_index(self) -> usize {
        match self {
            Self::PurrShort => 0,
            Self::PurrLong => 1,
            Self::Boop => 2,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HapticCapabilities {
    pub supported: bool,
    pub enabled: bool,
}

#[cfg(any(target_os = "macos", test))]
#[derive(Debug, Default)]
struct ThrottleState {
    /// Per-pattern last accepted timestamp (in ms relative to controller epoch).
    last_accepted_ms: [Option<u64>; 3],
    /// Global timestamp (ms) until which an active multi-pulse sequence occupies the actuator.
    busy_until_ms: u64,
}

/// Thread-safe haptic scheduler with atomic cooldown throttling and sequence deduplication.
pub struct HapticController {
    #[cfg(any(target_os = "macos", test))]
    epoch: Instant,
    #[cfg(any(target_os = "macos", test))]
    throttle: Mutex<ThrottleState>,
    generation: Arc<AtomicU64>,
    enabled_flag: Arc<AtomicBool>,
}

impl HapticController {
    pub fn new() -> Self {
        Self {
            #[cfg(any(target_os = "macos", test))]
            epoch: Instant::now(),
            #[cfg(any(target_os = "macos", test))]
            throttle: Mutex::new(ThrottleState::default()),
            generation: Arc::new(AtomicU64::new(0)),
            enabled_flag: Arc::new(AtomicBool::new(true)),
        }
    }

    pub fn sync_enabled(&self, enabled: bool) {
        self.enabled_flag.store(enabled, Ordering::Release);
        if !enabled {
            // Immediately cancel any in-flight delayed pulses when user turns haptics off or app exits.
            self.generation.fetch_add(1, Ordering::AcqRel);
        }
    }

    #[cfg(any(target_os = "macos", test))]
    pub fn now_ms(&self) -> u64 {
        self.epoch.elapsed().as_millis() as u64
    }

    /// Attempts to reserve a pulse sequence at `now_ms`.
    /// Returns `Some(generation)` if accepted, or `None` if disabled, throttled, or overlapping.
    #[cfg(any(target_os = "macos", test))]
    pub fn try_acquire(&self, pattern: HapticPattern, enabled: bool, now_ms: u64) -> Option<u64> {
        self.enabled_flag.store(enabled, Ordering::Release);
        if !enabled {
            return None;
        }
        let mut guard = self.throttle.lock().ok()?;
        let idx = pattern.slot_index();
        if let Some(last_ms) = guard.last_accepted_ms[idx] {
            if now_ms.saturating_sub(last_ms) < pattern.cooldown_ms() {
                return None;
            }
        }
        // Prevent overlapping multi-pulse sequences from interleaving into a harsh buzz.
        if now_ms < guard.busy_until_ms {
            return None;
        }
        guard.last_accepted_ms[idx] = Some(now_ms);
        let duration = pattern.total_duration_ms();
        guard.busy_until_ms = if duration > 0 {
            now_ms.saturating_add(duration).saturating_add(35)
        } else {
            now_ms.saturating_add(35)
        };
        let gen = self.generation.fetch_add(1, Ordering::AcqRel) + 1;
        Some(gen)
    }

    /// Triggers `pattern` through a custom pulse emitter (used by both production and unit tests).
    /// Returns `true` when accepted and dispatched; `false` when unsupported, disabled, invalid, or throttled.
    #[cfg(any(target_os = "macos", test))]
    pub fn trigger_with_emitter<F>(
        &self,
        pattern_name: &str,
        supported: bool,
        enabled: bool,
        now_ms: u64,
        emitter: F,
    ) -> bool
    where
        F: Fn(NativeFeedbackPattern) + Send + Sync + 'static,
    {
        if !supported || !enabled {
            self.sync_enabled(enabled);
            return false;
        }
        let Some(pattern) = HapticPattern::from_name(pattern_name) else {
            return false;
        };
        let Some(gen) = self.try_acquire(pattern, enabled, now_ms) else {
            return false;
        };

        let pulses = pattern.pulses();
        let Some((first, rest)) = pulses.split_first() else {
            return false;
        };

        let emitter = Arc::new(emitter);
        // Pulse 0 fires immediately (0ms) with zero thread overhead for single-pulse patterns like `boop`.
        if first.offset_ms == 0 {
            emitter(first.pattern);
        }

        if rest.is_empty() && first.offset_ms == 0 {
            return true;
        }

        let gen_ref = Arc::clone(&self.generation);
        let enabled_ref = Arc::clone(&self.enabled_flag);
        let scheduled: Vec<HapticPulse> = if first.offset_ms == 0 {
            rest.to_vec()
        } else {
            pulses.to_vec()
        };

        let _ = std::thread::Builder::new()
            .name("momoyu-haptic-seq".to_string())
            .spawn(move || {
                let mut prev_ms = 0u64;
                for pulse in scheduled {
                    let wait_ms = pulse.offset_ms.saturating_sub(prev_ms);
                    prev_ms = pulse.offset_ms;
                    if wait_ms > 0 {
                        std::thread::sleep(Duration::from_millis(wait_ms));
                    }
                    if !enabled_ref.load(Ordering::Acquire)
                        || gen_ref.load(Ordering::Acquire) != gen
                    {
                        break;
                    }
                    emitter(pulse.pattern);
                }
            });

        true
    }
}

fn global_controller() -> &'static HapticController {
    static CTRL: OnceLock<HapticController> = OnceLock::new();
    CTRL.get_or_init(HapticController::new)
}

/// Returns whether native Force Touch haptic feedback is supported on this OS.
pub fn is_platform_supported() -> bool {
    #[cfg(target_os = "macos")]
    {
        macos_native::is_available()
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}

pub fn capabilities(enabled: bool) -> HapticCapabilities {
    let supported = is_platform_supported();
    HapticCapabilities {
        supported,
        enabled: supported && enabled,
    }
}

pub fn sync_enabled(enabled: bool) {
    global_controller().sync_enabled(enabled);
}

/// Production entry point invoked by the Tauri command `trigger_cat_haptic`.
#[cfg(target_os = "macos")]
pub fn trigger_for_app(app: &tauri::AppHandle, pattern: &str, enabled: bool) -> bool {
    let supported = is_platform_supported();
    let ctrl = global_controller();
    let app_handle = app.clone();
    ctrl.trigger_with_emitter(pattern, supported, enabled, ctrl.now_ms(), move |native_pat| {
        // Dispatch strictly through Tauri's live main-thread loop; if `run_on_main_thread`
        // returns `Err` (app is shutting down / event loop closed), silently drop the pulse
        // rather than enqueueing onto `_dispatch_main_q` during teardown.
        let _ = app_handle.run_on_main_thread(move || {
            macos_native::perform_feedback_safe(native_pat);
        });
    })
}

/// Production entry point on non-macOS platforms (zero-warning graceful no-op).
#[cfg(not(target_os = "macos"))]
pub fn trigger_for_app(_app: &tauri::AppHandle, _pattern: &str, enabled: bool) -> bool {
    global_controller().sync_enabled(enabled);
    false
}

#[cfg(target_os = "macos")]
pub(crate) mod macos_native {
    use super::{NativeFeedbackPattern, PERFORMANCE_TIME_NOW};
    use objc2::rc::autoreleasepool;
    use objc2::runtime::{AnyClass, AnyObject};
    use objc2::{msg_send, MainThreadMarker};
    use std::ffi::c_void;

    #[repr(C)]
    struct DispatchObject {
        _private: [u8; 0],
    }

    extern "C" {
        #[link_name = "_dispatch_main_q"]
        static DISPATCH_MAIN_Q: DispatchObject;
        fn dispatch_async_f(
            queue: *const DispatchObject,
            context: *mut c_void,
            work: extern "C" fn(*mut c_void),
        );
    }

    /// Checks whether `NSHapticFeedbackManager` exists in the AppKit runtime (macOS 10.11+).
    pub fn is_available() -> bool {
        AnyClass::get(c"NSHapticFeedbackManager").is_some()
    }

    /// Invokes `[[NSHapticFeedbackManager defaultPerformer] performFeedbackPattern:performanceTime:]`.
    /// Must ONLY be called on the macOS main thread.
    pub fn perform_feedback_on_main_thread(
        _mtm: MainThreadMarker,
        pattern: NativeFeedbackPattern,
    ) -> bool {
        autoreleasepool(|_| {
            let Some(cls) = AnyClass::get(c"NSHapticFeedbackManager") else {
                return false;
            };
            unsafe {
                let performer: *mut AnyObject = msg_send![cls, defaultPerformer];
                if performer.is_null() {
                    return false;
                }
                let _: () = msg_send![
                    performer,
                    performFeedbackPattern: pattern as isize,
                    performanceTime: PERFORMANCE_TIME_NOW
                ];
                true
            }
        })
    }

    extern "C" fn dispatch_trampoline(ctx: *mut c_void) {
        if let Some(mtm) = MainThreadMarker::new() {
            let raw = ctx as isize;
            let pattern = match raw {
                1 => NativeFeedbackPattern::Alignment,
                2 => NativeFeedbackPattern::LevelChange,
                _ => NativeFeedbackPattern::Generic,
            };
            let _ = perform_feedback_on_main_thread(mtm, pattern);
        }
    }

    /// Safe entry point callable from ANY thread: executes directly if already on the main
    /// thread, or asynchronously dispatches onto `_dispatch_main_q` otherwise.
    pub fn perform_feedback_safe(pattern: NativeFeedbackPattern) -> bool {
        if !is_available() {
            return false;
        }
        if let Some(mtm) = MainThreadMarker::new() {
            return perform_feedback_on_main_thread(mtm, pattern);
        }
        unsafe {
            dispatch_async_f(
                std::ptr::addr_of!(DISPATCH_MAIN_Q),
                pattern as isize as *mut c_void,
                dispatch_trampoline,
            );
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicUsize;

    #[test]
    fn appkit_enum_constants_match_macos_sdk_headers() {
        // Per AppKit/NSHapticFeedback.h:
        // Default = 0, Now = 1, DrawCompleted = 2
        assert_eq!(PERFORMANCE_TIME_NOW, 1);
        assert_eq!(NativeFeedbackPattern::Generic as isize, 0);
        assert_eq!(NativeFeedbackPattern::Alignment as isize, 1);
        assert_eq!(NativeFeedbackPattern::LevelChange as isize, 2);
    }

    #[test]
    fn pulse_patterns_match_gate1_spec() {
        assert_eq!(HapticPattern::from_name("purr_short"), Some(HapticPattern::PurrShort));
        assert_eq!(HapticPattern::from_name(" PURR_LONG "), Some(HapticPattern::PurrLong));
        assert_eq!(HapticPattern::from_name("boop"), Some(HapticPattern::Boop));

        assert_eq!(HapticPattern::PurrShort.cooldown_ms(), 420);
        assert_eq!(
            HapticPattern::PurrShort.pulses(),
            &[
                HapticPulse { offset_ms: 0, pattern: NativeFeedbackPattern::Alignment },
                HapticPulse { offset_ms: 70, pattern: NativeFeedbackPattern::Alignment },
                HapticPulse { offset_ms: 145, pattern: NativeFeedbackPattern::Alignment },
            ]
        );

        assert_eq!(HapticPattern::PurrLong.cooldown_ms(), 700);
        assert_eq!(
            HapticPattern::PurrLong.pulses(),
            &[
                HapticPulse { offset_ms: 0, pattern: NativeFeedbackPattern::Alignment },
                HapticPulse { offset_ms: 75, pattern: NativeFeedbackPattern::Alignment },
                HapticPulse { offset_ms: 150, pattern: NativeFeedbackPattern::Alignment },
                HapticPulse { offset_ms: 230, pattern: NativeFeedbackPattern::Alignment },
                HapticPulse { offset_ms: 310, pattern: NativeFeedbackPattern::LevelChange },
            ]
        );

        assert_eq!(HapticPattern::Boop.cooldown_ms(), 180);
        assert_eq!(
            HapticPattern::Boop.pulses(),
            &[HapticPulse { offset_ms: 0, pattern: NativeFeedbackPattern::Alignment }]
        );
    }

    #[test]
    fn cooldown_throttle_and_overlap_dedup_prevent_buzzing() {
        let ctrl = HapticController::new();

        // First purr_short succeeds at t=1000
        assert!(ctrl.try_acquire(HapticPattern::PurrShort, true, 1000).is_some());
        // Repeat within 420ms cooldown is rejected
        assert!(ctrl.try_acquire(HapticPattern::PurrShort, true, 1200).is_none());
        assert!(ctrl.try_acquire(HapticPattern::PurrShort, true, 1419).is_none());
        // Different pattern while purr_short sequence is still in-flight (0..180ms) is also deduplicated
        assert!(ctrl.try_acquire(HapticPattern::Boop, true, 1100).is_none());
        // Once in-flight sequence clears, boop is allowed
        assert!(ctrl.try_acquire(HapticPattern::Boop, true, 1200).is_some());
        // Boop obeys its own 180ms cooldown
        assert!(ctrl.try_acquire(HapticPattern::Boop, true, 1300).is_none());
        assert!(ctrl.try_acquire(HapticPattern::Boop, true, 1380).is_some());
        // purr_short allowed again once 420ms cooldown has elapsed and actuator is free
        assert!(ctrl.try_acquire(HapticPattern::PurrShort, true, 1420).is_some());

        // purr_long obeys 700ms cooldown
        assert!(ctrl.try_acquire(HapticPattern::PurrLong, true, 2000).is_some());
        assert!(ctrl.try_acquire(HapticPattern::PurrLong, true, 2699).is_none());
        assert!(ctrl.try_acquire(HapticPattern::PurrLong, true, 2700).is_some());
    }

    #[test]
    fn disabled_or_unsupported_emits_zero_pulses() {
        let ctrl = HapticController::new();
        let count = Arc::new(AtomicUsize::new(0));

        let c1 = Arc::clone(&count);
        assert!(!ctrl.trigger_with_emitter("purr_short", true, false, 100, move |_| {
            c1.fetch_add(1, Ordering::SeqCst);
        }));

        let c2 = Arc::clone(&count);
        assert!(!ctrl.trigger_with_emitter("boop", false, true, 200, move |_| {
            c2.fetch_add(1, Ordering::SeqCst);
        }));

        assert_eq!(count.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn invalid_pattern_names_fail_safely() {
        let ctrl = HapticController::new();
        let count = Arc::new(AtomicUsize::new(0));
        for bad in ["", "   ", "unknown", "purr_ultra", "buzz;rm -rf"] {
            assert_eq!(HapticPattern::from_name(bad), None);
            let c = Arc::clone(&count);
            assert!(!ctrl.trigger_with_emitter(bad, true, true, 500, move |_| {
                c.fetch_add(1, Ordering::SeqCst);
            }));
        }
        assert_eq!(count.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn boop_emits_single_alignment_pulse_and_concurrent_calls_dedup() {
        let ctrl = Arc::new(HapticController::new());
        let emitted = Arc::new(Mutex::new(Vec::new()));
        let mut handles = Vec::new();
        for _ in 0..8 {
            let ctrl_c = Arc::clone(&ctrl);
            let emitted_c = Arc::clone(&emitted);
            handles.push(std::thread::spawn(move || {
                ctrl_c.trigger_with_emitter("boop", true, true, 5000, move |pat| {
                    emitted_c.lock().unwrap().push(pat);
                })
            }));
        }
        let accepted: usize = handles
            .into_iter()
            .map(|h| h.join().unwrap())
            .filter(|&ok| ok)
            .count();
        assert_eq!(accepted, 1);
        assert_eq!(*emitted.lock().unwrap(), vec![NativeFeedbackPattern::Alignment]);
    }

    #[test]
    fn purr_short_dispatches_all_three_pulses_and_cancels_when_disabled() {
        let ctrl = HapticController::new();
        let emitted = Arc::new(Mutex::new(Vec::new()));
        let emitted_c = Arc::clone(&emitted);
        assert!(ctrl.trigger_with_emitter("purr_short", true, true, 1000, move |pat| {
            emitted_c.lock().unwrap().push(pat);
        }));
        std::thread::sleep(Duration::from_millis(220));
        assert_eq!(
            *emitted.lock().unwrap(),
            vec![
                NativeFeedbackPattern::Alignment,
                NativeFeedbackPattern::Alignment,
                NativeFeedbackPattern::Alignment,
            ]
        );

        // Now verify mid-sequence cancellation if disabled right after pulse 0
        let emitted2 = Arc::new(Mutex::new(Vec::new()));
        let emitted2_c = Arc::clone(&emitted2);
        assert!(ctrl.trigger_with_emitter("purr_long", true, true, 2000, move |pat| {
            emitted2_c.lock().unwrap().push(pat);
        }));
        ctrl.sync_enabled(false);
        std::thread::sleep(Duration::from_millis(120));
        assert_eq!(emitted2.lock().unwrap().len(), 1);
    }

    #[test]
    fn capabilities_reflect_platform_and_setting() {
        let cap_on = capabilities(true);
        let cap_off = capabilities(false);
        #[cfg(target_os = "macos")]
        {
            assert!(cap_on.supported);
            assert!(cap_on.enabled);
            assert!(cap_off.supported);
            assert!(!cap_off.enabled);
        }
        #[cfg(not(target_os = "macos"))]
        {
            assert!(!cap_on.supported);
            assert!(!cap_on.enabled);
            assert!(!cap_off.supported);
            assert!(!cap_off.enabled);
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn macos_objc_haptic_wrapper_is_available_and_thread_safe() {
        assert!(macos_native::is_available());
        // Calling from a cargo test worker thread safely dispatches onto the main queue without panicking or blocking.
        assert!(macos_native::perform_feedback_safe(
            NativeFeedbackPattern::Alignment
        ));
    }
}
