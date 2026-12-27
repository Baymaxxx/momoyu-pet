//! Time-based state for native cursor frames. No input hooks or screen reads.
//! Spring.step is adapted from Purrsor / CatKit / Math.swift (MIT, Leolty).
#[derive(Default)]
struct Spring {
    x: f64,
    v: f64,
}
impl Spring {
    fn step(&mut self, target: f64, dt: f64) -> f64 {
        let w = 27.;
        let d = self.x - target;
        let k = (self.v + w * d) * dt;
        let e = (-w * dt).exp();
        self.x = target + (d + k) * e;
        self.v = (self.v - w * k) * e;
        self.x
    }
}

#[derive(Default)]
pub struct Motion {
    last: Option<(u64, f64, f64)>,
    logical_x: f64,
    logical_y: f64,
    active: u64,
    speed: Spring,
    step: f64,
    running: bool,
    left: bool,
    facing_x: f64,
    reversing: bool,
    turn_x: f64,
    turn_at: u64,
    turns: u32,
    dizzy: u64,
    purr: u64,
    purr_pending: bool,
    wake: u64,
    pressed: u8,
    release: u64,
    drag: Option<(f64, f64)>,
    dragging: bool,
    roll: u64,
    meow: Option<(u64, usize)>,
    reaction: Option<(&'static str, u64, u64)>,
}

#[derive(Default, Clone, Copy)]
pub struct Input {
    pub x: f64,
    pub y: f64,
    pub dpi: u32,
    pub buttons: u8, // left, right, middle
    pub scroll: bool,
    pub busy: bool,
}

impl Motion {
    pub fn take_purr(&mut self) -> bool {
        std::mem::take(&mut self.purr_pending)
    }

    pub fn vocalize(&mut self, now: u64, level: f32) {
        self.active = now;
        self.meow = Some((now, (level * 4.).min(3.) as usize));
    }

    pub fn trigger_system_reaction(&mut self, now: u64, op: &'static str, count: u32) {
        self.active = now;
        let dur = match op {
            "trash_empty" => {
                if count >= 10 {
                    1700
                } else {
                    1400
                }
            }
            "file_copy" | "file_cut" => 950,
            "file_paste" => 650,
            "file_trash" | "file_delete_perm" => 750,
            "screenshot" => 850,
            "save_burst" => 800,
            "undo_burst" => 900,
            _ => return,
        };
        self.reaction = Some((op, now, dur));
    }

    pub fn frame(&mut self, now: u64, i: Input) -> usize {
        let Input {
            x: physical_x,
            y: physical_y,
            dpi,
            buttons,
            scroll,
            busy,
        } = i;
        let sample = (now, physical_x, physical_y);
        let (last, px, py) = self.last.replace(sample).unwrap_or_else(|| {
            self.active = now;
            sample
        });
        // The virtual desktop is in physical pixels, possibly with a negative
        // origin. Scaling absolute coordinates would invent a leap at a seam.
        let scale = if dpi == 0 { 1. } else { 96. / dpi as f64 };
        let dx = (physical_x - px) * scale;
        let dy = (physical_y - py) * scale;
        self.logical_x += dx;
        self.logical_y += dy;
        let (x, y) = (self.logical_x, self.logical_y);
        let dt = (now - last).clamp(1, 100) as f64 / 1000.;
        let dist = dx.hypot(dy);
        let speed = self.speed.step((dist / dt).min(2400.), dt);
        self.running = speed > if self.running { 390. } else { 480. };
        let quiet = now - self.active;
        if dist > 0.2 || buttons != 0 || scroll || busy {
            if quiet >= 9000 {
                self.wake = now + 170;
                self.step = 0.;
                self.turns = 0;
                self.turn_x = x;
                self.purr = 0;
                self.dizzy = 0;
                self.roll = 0;
            }
            self.active = now;
        }
        // Ignore tiny reversals while moving vertically or stopping, but let
        // several small steps in the same direction add up to a real turn.
        if dx != 0. {
            let towards_left = dx < 0.;
            if self.left == towards_left || (x - self.facing_x).abs() >= 2. {
                self.left = towards_left;
                self.facing_x = x;
            }
            let reverse = (x < self.turn_x) != self.reversing;
            if reverse && (x - self.turn_x).abs() >= 15. {
                if now - self.turn_at > 290 {
                    self.turns = 0;
                }
                self.turns += 1;
                if self.turns >= 7 && now - self.turn_at < 180 {
                    self.dizzy = now + 1500;
                    self.turns = 0;
                } else if self.turns >= 4 {
                    if self.purr <= now && self.dizzy <= now {
                        self.purr_pending = true;
                    }
                    self.purr = now + 650;
                }
                self.reversing = !self.reversing;
                self.turn_at = now;
                self.turn_x = x;
            } else if !reverse {
                self.turn_x = x;
            }
        }
        if scroll && now >= self.roll {
            self.roll = now + 420;
        }
        // Track the button even when a volume bubble covers the pose. Once
        // dragging, returning to the anchor must not produce a second click.
        if buttons & 1 != 0 {
            let (sx, sy) = *self.drag.get_or_insert((x, y));
            self.dragging |= (x - sx).hypot(y - sy) > 5.;
        } else {
            self.drag = None;
            self.dragging = false;
        }
        if buttons != 0 {
            self.release = if self.dragging { 0 } else { now + 125 };
            self.pressed = buttons;
        }
        if let Some((start, stage)) = self.meow {
            if now - start < 650 {
                return 36 + stage;
            }
        }
        if self.dragging {
            return 13;
        }
        if self.release > now {
            return match self.pressed {
                1 => 10,
                2 => 11,
                _ => 12,
            };
        }
        if let Some((op, start, dur)) = self.reaction {
            let elapsed = now.saturating_sub(start);
            if elapsed < dur {
                return match op {
                    "trash_empty" => {
                        if elapsed < dur * 2 / 3 {
                            14 + ((elapsed / 70) % 6) as usize
                        } else {
                            20 + ((elapsed / 110) % 4) as usize
                        }
                    }
                    "file_copy" | "file_cut" => 20 + ((elapsed / 130) % 4) as usize,
                    "file_paste" => {
                        if elapsed < 240 {
                            10
                        } else {
                            20 + ((elapsed / 120) % 4) as usize
                        }
                    }
                    "file_trash" | "file_delete_perm" => {
                        if elapsed < 360 {
                            11 + ((elapsed / 120) % 2) as usize
                        } else {
                            14 + ((elapsed / 90) % 4) as usize
                        }
                    }
                    "screenshot" => {
                        if elapsed < 320 {
                            31
                        } else {
                            20 + ((elapsed / 140) % 4) as usize
                        }
                    }
                    "save_burst" => {
                        if (elapsed / 130) % 2 == 0 {
                            10
                        } else {
                            12
                        }
                    }
                    "undo_burst" => 24 + ((elapsed / 120) % 3) as usize,
                    _ => 20,
                };
            } else {
                self.reaction = None;
            }
        }
        if self.roll > now {
            return 14 + ((self.roll - now - 1) / 70) as usize;
        }
        if self.dizzy > now {
            return if self.dizzy - now < 750 {
                26
            } else {
                24 + (now / 110 % 2) as usize
            };
        }
        if self.purr > now {
            return 20 + (now / 125 % 4) as usize;
        }
        if busy {
            return 32 + (now / 120 % 4) as usize;
        }
        if self.wake > now {
            return 31;
        }
        if speed > 12. {
            self.step += dt * (6. + speed / 65.).min(16.);
            return 2
                + (if self.left { 38 } else { 0 })
                + (if self.running { 4 } else { 0 })
                + self.step as usize % 4;
        }
        match now - self.active {
            14000.. => 29 + (now / 950 % 2) as usize,
            9000.. => 28,
            4000.. => 27,
            _ => usize::from(now % 3800 < 110),
        }
    }
}

/// A new endpoint or unmute establishes a baseline. A burst gets one short
/// vocalization, while its bubble tracks every new level.
#[derive(Default)]
pub struct Volume {
    last: Option<(u64, f32, bool)>,
    ready: u64,
    changed: Option<u64>,
    pending: Option<u64>,
}

#[derive(Debug, Default, PartialEq)]
pub struct Feedback {
    pub bubble: Option<f32>,
    pub sound: bool,
    pub silence: bool,
}
impl Volume {
    // Display eligibility is sampled faster than the audio endpoint. A brief
    // loss of the arrow may fall entirely between two endpoint samples.
    pub fn cancel_pending(&mut self) {
        if self.pending.take().is_some() {
            // A cancelled tap has not spent the next gesture's sound budget.
            self.changed = None;
        }
    }

    pub fn sample(
        &mut self,
        now: u64,
        device: u64,
        level: f32,
        muted: bool,
        audio: bool,
    ) -> Feedback {
        let mut out = Feedback::default();
        if device == 0 || !level.is_finite() || !(0.0..=1.0).contains(&level) {
            *self = Self::default();
            out.silence = true;
            return out;
        }
        let previous = self.last.replace((device, level, muted));
        if previous.map(|p| p.0) != Some(device) {
            self.ready = now + 750;
            self.changed = None;
            self.pending = None;
            out.silence = true;
            return out;
        }
        let (_, old, was_muted) = previous.unwrap();
        if !audio || muted || level <= 0.001 || was_muted || now < self.ready {
            self.cancel_pending();
            out.silence = true;
        }
        if now >= self.ready && !muted && !was_muted && level > 0.001 && (old - level).abs() > 0.001
        {
            out.bubble = Some(level);
            if audio {
                if self.changed.is_none_or(|t| now - t >= 800) {
                    self.pending = Some(now);
                }
                self.changed = Some(now);
            }
        }
        // Settle short taps; long slider gestures still sound once.
        if let (Some(start), Some(last)) = (self.pending, self.changed) {
            if now - last >= 105 || now - start >= 260 {
                self.pending = None;
                out.sound = true;
            }
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_gesture_at_different_scales_has_the_same_gait_and_drag() {
        fn replay(dpi: u32) -> Vec<usize> {
            let scale = dpi as f64 / 96.;
            let mut motion = Motion::default();
            let mut input = Input {
                dpi,
                ..Input::default()
            };
            let mut frames = Vec::new();
            for n in 0..20 {
                input.x = -2400. + 6. * n as f64 * scale;
                frames.push(motion.frame(n * 20, input));
            }
            assert!((2..6).contains(frames.last().unwrap()));
            let anchor = input.x;
            for (n, delta) in [0., 4., 7., 0.].into_iter().enumerate() {
                input.buttons = 1;
                input.x = anchor + scale * delta;
                frames.push(motion.frame(400 + 20 * n as u64, input));
            }
            assert_eq!(&frames[20..], &[10, 10, 13, 13]);
            input.buttons = 0;
            assert!(!matches!(motion.frame(480, input), 10 | 13));
            frames
        }
        let expected = replay(96);
        for dpi in [120, 144, 168, 192, 240, 288] {
            assert_eq!(replay(dpi), expected, "{dpi} dpi");
        }
    }

    #[test]
    fn negative_monitor_seam_and_volume_slider_preserve_the_press() {
        let mut motion = Motion::default();
        let mut input = Input {
            x: -1921.,
            y: -900.,
            dpi: 96,
            buttons: 1,
            ..Input::default()
        };
        assert_eq!(motion.frame(0, input), 10);
        input.dpi = 192;
        input.x = -1919.;
        assert_eq!(motion.frame(16, input), 10);
        assert!(!motion.running);
        motion.vocalize(20, 0.6);
        input.y += 14.;
        assert_eq!(motion.frame(32, input), 38);
        input.y -= 14.;
        assert_eq!(motion.frame(680, input), 13);
        motion.vocalize(700, 0.8);
        input.buttons = 0;
        motion.frame(716, input);
        input.buttons = 1;
        input.x += 40.;
        assert_eq!(motion.frame(1400, input), 10);
    }

    #[test]
    fn tiny_reversals_and_threshold_noise_keep_the_gait_stable() {
        let mut motion = Motion::default();
        let mut input = Input {
            dpi: 192,
            ..Input::default()
        };
        motion.frame(0, input);
        for n in 1..=36 {
            input.x += if n <= 18 { 24. } else { 18. };
            let frame = motion.frame(n * 20, input);
            if n >= 10 {
                assert!((6..10).contains(&frame));
            }
        }
        input.x -= 1.;
        assert!((2..10).contains(&motion.frame(740, input)));
        input.x -= 4.;
        assert!((40..48).contains(&motion.frame(760, input)));
    }

    #[test]
    fn quiet_devices_and_one_sound_per_gesture() {
        let mut v = Volume::default();
        for (t, id, level, muted) in [
            (0, 1, 0.5, false),
            (130, 1, 0.9, false),
            (1500, 2, 0.1, false),
            (1700, 2, 0.6, false),
            (2400, 2, 0.7, true),
            (2600, 2, 0.8, false),
            (2900, 2, 0., false),
        ] {
            let out = v.sample(t, id, level, muted, true);
            assert!(!out.sound && out.bubble.is_none());
        }
        let mut count = 0;
        for i in 1..16 {
            let f = v.sample(3000 + i * 60, 2, i as f32 / 16., false, true);
            assert!(f.bubble.is_some());
            count += usize::from(f.sound);
        }
        assert_eq!(count, 1);
        v.sample(5400, 2, 0.3, false, true);
        assert!(v.sample(5510, 2, 0.3, false, true).sound);
        v.sample(7000, 2, 0.2, false, true);
        assert!(!v.sample(7140, 2, 0.2, true, true).sound);
        v.sample(8200, 2, 0.5, false, true);
        v.sample(9200, 2, 0.7, false, true);
        assert!(!v.sample(9330, 2, 0.7, false, false).sound);
    }
    #[test]
    fn interrupted_volume_tap_does_not_replay_or_block_the_next_tap() {
        let mut v = Volume::default();
        v.sample(40, 1, 0.04, false, true);
        let tap = v.sample(1064, 1, 0.30, false, true);
        assert_eq!(tap.bubble, Some(0.30));
        assert!(!tap.sound);
        // Lost the foreground at 1080 ms and regained it at 1120 ms. No
        // endpoint reading occurred in between.
        v.cancel_pending();
        assert!(!v.sample(1136, 1, 0.30, false, true).sound);
        assert!(!v.sample(1200, 1, 0.30, false, true).sound);
        assert_eq!(v.sample(1280, 1, 0.40, false, true).bubble, Some(0.40));
        assert!(v.sample(1424, 1, 0.40, false, true).sound);
    }

    #[test]
    fn visible_volume_burst_sounds_once_even_with_direction_changes() {
        let mut v = Volume::default();
        v.sample(40, 1, 0.04, false, true);
        let mut sounds = 0;
        for (i, level) in [0.06, 0.08, 0.10, 0.08, 0.06, 0.08, 0.10]
            .into_iter()
            .enumerate()
        {
            let f = v.sample(1064 + i as u64 * 75, 1, level, false, true);
            assert_eq!(f.bubble, Some(level));
            sounds += usize::from(f.sound);
        }
        assert_eq!(sounds, 1);
        // Leaving after playback must not reset the burst cooldown.
        v.cancel_pending();
        v.sample(1650, 1, 0.12, false, true);
        assert!(!v.sample(1800, 1, 0.12, false, true).sound);
    }

    #[test]
    fn muted_inactive_and_switched_outputs_do_not_replay_volume_events() {
        let mut v = Volume::default();
        v.sample(0, 1, 0.04, false, true);
        v.sample(900, 1, 0.06, false, true);
        assert!(v.sample(975, 1, 0.06, true, true).silence);
        assert!(v.sample(1050, 1, 0.06, false, true).silence);
        let inactive = v.sample(1125, 1, 0.08, false, false);
        assert!(inactive.silence && !inactive.sound);
        assert!(!v.sample(1275, 1, 0.08, false, true).sound);
        v.sample(1350, 1, 0.10, false, true);
        assert!(v.sample(1500, 1, 0.10, false, true).sound);
        v.sample(2400, 1, 0.20, false, true);
        assert!(v.sample(2475, 2, 0.70, false, true).silence);
        assert!(v.sample(2625, 2, 0.73, false, true).silence);
        assert!(!v.sample(3375, 2, 0.73, false, true).sound);
        v.sample(3450, 2, 0.75, false, true);
        assert!(v.sample(3600, 2, 0.75, false, true).sound);
    }

    #[test]
    fn held_slider_tracks_level_and_muting_cancels_pending_audio() {
        let mut motion = Motion::default();
        let mut volume = Volume::default();
        let mut i = Input {
            buttons: 1,
            ..Input::default()
        };
        assert_eq!(motion.frame(40, i), 10);
        i.x = 12.;
        assert_eq!(motion.frame(150, i), 13);
        volume.sample(150, 1, 0.5, false, true);
        for (n, value) in [0.09, 0.31, 0.71, 1.0].into_iter().enumerate() {
            let now = 1100 + (n as u64) * 35;
            let event = volume.sample(now, 1, value, false, true);
            motion.vocalize(now, event.bubble.unwrap());
            i.x += 8.;
            assert_eq!(motion.frame(now, i), 36 + n);
        }
        assert!(volume.sample(1210, 1, 0., false, true).silence);
        assert!(!volume.sample(1500, 1, 0., false, true).sound);
        volume.sample(2400, 1, 0.55, false, true);
        assert!(volume.sample(2510, 2, 0.8, false, true).silence);
        assert!(!volume.sample(3500, 2, 0.8, false, true).sound);
        assert!(volume.sample(3610, 0, f32::NAN, false, true).silence);
    }

    #[test]
    fn gait_direction_and_busy() {
        let mut m = Motion::default();
        for j in 0..12 {
            let f = m.frame(
                j * 20,
                Input {
                    x: j as f64 * 3.,
                    ..Input::default()
                },
            );
            if j > 4 {
                assert!((2..6).contains(&f));
            }
        }
        for j in 0..12 {
            let f = m.frame(
                240 + j * 20,
                Input {
                    x: 33. - j as f64 * 24.,
                    ..Input::default()
                },
            );
            if j > 5 {
                assert!((44..48).contains(&f));
            }
        }
        assert!((32..36).contains(&m.frame(
            600,
            Input {
                busy: true,
                ..Input::default()
            }
        )));
    }

    #[test]
    fn gestures_and_sleep() {
        let mut m = Motion::default();
        let mut i = Input::default();
        m.frame(0, i);
        assert_eq!(m.frame(4000, i), 27);
        assert_eq!(m.frame(9100, i), 28);
        assert!(matches!(m.frame(15000, i), 29 | 30));
        i.x = 5.;
        assert_eq!(m.frame(16000, i), 31);
        for (j, f) in [(1, 10), (2, 11), (4, 12)] {
            i.buttons = j;
            assert_eq!(m.frame(17000 + j as u64 * 100, i), f);
        }
        i.buttons = 1;
        m.frame(18000, i);
        i.x += 10.;
        assert_eq!(m.frame(18100, i), 13);
        i.buttons = 0;
        i.scroll = true;
        assert!((14..20).contains(&m.frame(19000, i)));
        i.scroll = false;
        for n in 0..10 {
            i.x = if n % 2 == 0 { 100. } else { 20. };
            let f = m.frame(20000 + n * 85, i);
            if n == 5 {
                assert!(m.take_purr());
                assert!(!m.take_purr());
                assert!((20..24).contains(&f));
            }
            if n == 9 {
                assert!((24..27).contains(&f));
            }
        }
        m.vocalize(21200, 0.8);
        assert_eq!(m.frame(21201, i), 39);
        m.trigger_system_reaction(22000, "trash_empty", 12);
        let trash_f = m.frame(22100, i);
        assert!((14..24).contains(&trash_f));
        m.trigger_system_reaction(24000, "undo_burst", 3);
        let undo_f = m.frame(24100, i);
        assert!((24..27).contains(&undo_f));
    }
}
