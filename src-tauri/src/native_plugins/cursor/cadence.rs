use std::time::Duration;

/// After yielding to a resize or text cursor, the next mouse move can
/// immediately select the stock arrow. Recheck eligibility before another
/// display refresh without keeping the worker at high frequency when idle.
/// This only schedules a read. It never authorizes a cursor replacement.
pub(super) fn sample_delay(installed: bool, since_release: Option<Duration>) -> Duration {
    let ms = if installed {
        16
    } else if since_release.is_some_and(|age| age < Duration::from_secs(1)) {
        8
    } else {
        40
    };
    Duration::from_millis(ms)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initial_and_sustained_absence_keep_the_idle_cadence() {
        assert_eq!(sample_delay(false, None), Duration::from_millis(40));
        for ms in [1_000, 1_001, 60_000] {
            let age = Some(Duration::from_millis(ms));
            assert_eq!(sample_delay(false, age), Duration::from_millis(40));
        }
        assert_eq!(sample_delay(true, None), Duration::from_millis(16));
        assert_eq!(
            sample_delay(true, Some(Duration::ZERO)),
            Duration::from_millis(16)
        );
    }

    #[test]
    fn short_special_cursor_excursions_have_a_bounded_return_wait() {
        // Single-screen 192 DPI trace: resize for 650.2 ms, text for 250.1 ms.
        // Sweep the phase of the last active tick. Measure scheduled delay,
        // independent of OS timer resolution or screen-capture timing.
        for us in [650_200, 250_100] {
            let back = Duration::from_micros(us);
            for phase in 0..16 {
                let mut elapsed = Duration::from_millis(phase);
                let released = elapsed;
                while elapsed < back {
                    elapsed += sample_delay(false, Some(elapsed - released));
                }
                assert!(elapsed - back < Duration::from_millis(8));
            }
        }
    }
}
