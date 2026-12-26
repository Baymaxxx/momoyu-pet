//! The WebView reports its final (unanimated) surface in window CSS pixels.
//! It already includes the headroom and lateral aprons. Never offset it a second time.

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) enum NoticeHit {
    #[default]
    Closed,
    LegacyBand,
    Surface {
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        radius: i32,
    },
}

impl NoticeHit {
    pub(crate) fn from_ipc(open: bool, bounds: Option<[i32; 5]>) -> Self {
        if !open {
            return Self::Closed;
        }
        let Some([x, y, w, h, r]) = bounds else {
            // An older frontend supplies only the boolean flag.
            return Self::LegacyBand;
        };
        if x < 0
            || y < 0
            || !(1..=4096).contains(&w)
            || !(1..=4096).contains(&h)
            || x > 16384
            || y > 16384
        {
            return Self::Closed;
        }
        Self::Surface {
            x,
            y,
            w,
            h,
            radius: r.clamp(0, w.min(h) / 2),
        }
    }

    fn inset_for_row(row: f64, height: i32, radius: i32) -> f64 {
        let r = f64::from(radius);
        let dy = (r - row.min(f64::from(height) - row)).max(0.0);
        r - (r * r - dy * dy).max(0.0).sqrt()
    }

    pub(crate) fn contains_physical(self, dx: f64, dy: f64, scale: f64) -> bool {
        let Self::Surface { x, y, w, h, radius } = self else {
            return false;
        };
        if !scale.is_finite() || scale <= 0.0 {
            return false;
        }
        let col = dx / scale - f64::from(x);
        let row = dy / scale - f64::from(y);
        if !(0.0..f64::from(h)).contains(&row) {
            return false;
        }
        let inset = Self::inset_for_row(row, h, radius);
        col >= inset && col < f64::from(w) - inset
    }

    // GTK uses integer logical regions. Split just the rounded corners into
    // horizontal spans and leave the middle as one rectangle.
    #[cfg_attr(not(target_os = "linux"), allow(dead_code))]
    pub(crate) fn append_gtk_region(
        self,
        rects: &mut Vec<(i32, i32, i32, i32)>,
        win_w: i32,
        win_h: i32,
    ) {
        let Self::Surface { x, y, w, h, radius } = self else {
            return;
        };
        let mut row = 0;
        while row < h && y + row < win_h {
            let inset = Self::inset_for_row(f64::from(row) + 0.5, h, radius).round() as i32;
            let rows = if row == radius {
                (h - 2 * radius).max(1)
            } else {
                1
            };
            let width = (x + w - inset).min(win_w) - (x + inset);
            if width > 0 {
                rects.push((x + inset, y + row, width, rows.min(win_h - y - row)));
            }
            row += rows;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::NoticeHit;

    #[test]
    fn follows_css_bounds_at_fractional_and_retina_scales() {
        let hit = NoticeHit::from_ipc(true, Some([36, 208, 376, 56, 16]));
        for scale in [1.0, 1.25, 1.5, 2.0, 3.0] {
            let at = |x: f64, y: f64| hit.contains_physical(x * scale, y * scale, scale);
            assert!(at(44., 234.) && at(402., 253.));
            assert!(!at(36., 208.) && !at(411., 263.)); // transparent corners
            assert!(!at(200., 15.) && !at(200., 264.));
            assert!(!at(35., 220.) && !at(412., 220.));
        }
    }

    #[test]
    fn closing_or_invalid_geometry_does_not_reserve_a_strip() {
        assert_eq!(NoticeHit::from_ipc(true, None), NoticeHit::LegacyBand);
        assert_eq!(NoticeHit::from_ipc(false, None), NoticeHit::Closed);
        for bounds in [
            [0, 0, 0, 88, 4],
            [-1, 18, 40, 30, 2],
            [0, 0, i32::MAX, 80, 6],
        ] {
            assert_eq!(NoticeHit::from_ipc(true, Some(bounds)), NoticeHit::Closed);
        }
        let old = Some([6, 8, 260, 48, 18]);
        assert!(NoticeHit::from_ipc(true, old).contains_physical(20., 20., 1.));
        assert!(!NoticeHit::from_ipc(false, old).contains_physical(20., 20., 1.));
    }

    #[test]
    fn gtk_spans_clamp_to_window_and_match_desktop_hit_geometry() {
        for bounds in [
            [5, 90, 240, 36, 18],
            [10, 12, 370, 55, 16],
            [5, 5, 224, 102, 16],
        ] {
            let hit = NoticeHit::from_ipc(true, Some(bounds));
            let mut spans = Vec::new();
            hit.append_gtk_region(&mut spans, 232, 117);
            for y in 0..124 {
                for x in 0..240 {
                    let covered = spans
                        .iter()
                        .any(|&(l, t, w, h)| x >= l && x < l + w && y >= t && y < t + h);
                    let expected = x < 232
                        && y < 117
                        && hit.contains_physical(x as f64 + 0.5, y as f64 + 0.5, 1.);
                    assert_eq!(covered, expected, "({x},{y}) in {bounds:?}");
                }
            }
        }
    }
}
