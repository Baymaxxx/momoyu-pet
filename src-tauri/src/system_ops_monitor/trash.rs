//! APFS counts all immediate children in st_nlink, including Finder metadata.
//! Counting alone cannot distinguish a deletion from Put Back. Observe direct
//! removals only during a Finder request, without enumerating entries.
use super::SystemOpKind;
use std::ffi::{c_char, c_void, CString};
use std::fs::symlink_metadata;
use std::io::{self, ErrorKind};
use std::os::unix::{ffi::OsStrExt, fs::MetadataExt};
use std::path::Path;
use std::ptr::NonNull;

type Event = (SystemOpKind, u32);

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
struct Snapshot {
    inode: u64,
    entries: u64,
    items: u64,
}

impl Snapshot {
    fn read(root: &Path) -> io::Result<Self> {
        let dir = symlink_metadata(root)?;
        if !dir.is_dir() || dir.nlink() < 2 {
            return Err(ErrorKind::InvalidData.into());
        }
        let entries = dir.nlink() - 2;
        let mut items = entries;
        if entries > 0 {
            // Fixed system markers only. No glob, directory listing, symlink
            // traversal or file contents. A dot prefix does not imply metadata.
            for marker in [".DS_Store", ".localized"] {
                match symlink_metadata(root.join(marker)) {
                    Ok(m) if m.is_file() => {
                        items = items.checked_sub(1).ok_or(ErrorKind::InvalidData)?;
                    }
                    Ok(_) => {}
                    Err(e) if e.kind() == ErrorKind::NotFound => {}
                    Err(e) => return Err(e),
                }
            }
            // A torn sample cannot establish a baseline.
            let end = symlink_metadata(root)?;
            if (dir.ino(), dir.nlink(), dir.mtime(), dir.mtime_nsec())
                != (end.ino(), end.nlink(), end.mtime(), end.mtime_nsec())
            {
                return Err(ErrorKind::Interrupted.into());
            }
        }
        Ok(Self {
            inode: dir.ino(),
            entries,
            items,
        })
    }
}

#[derive(Default)]
struct Tracker {
    last: Option<Snapshot>,
    initial: Option<Snapshot>,
}

impl Tracker {
    fn begin(&mut self) {
        self.initial = self.last.filter(|s| s.items > 0);
    }

    // A request can be the first poll after an arrival. Record its ordinary
    // event first, then decide whether this sample can anchor FUTURE removals.
    // Never use a decrease, root change or an ambiguous marker rename as proof.
    fn sample_request(&mut self, current: Snapshot) -> (Option<Event>, bool) {
        let previous = self.last;
        let event = self.observe(current, None);
        let eligible = previous.is_some_and(|before| {
            before.inode == current.inode
                && current.items > 0
                && (before.items == current.items
                    || matches!(event, Some((SystemOpKind::FileTrash, added))
                        if current.items.checked_sub(before.items) == Some(u64::from(added))))
        });
        (event, eligible)
    }

    fn observe(&mut self, current: Snapshot, removals: Option<u64>) -> Option<Event> {
        let previous = self.last.replace(current)?;
        if current.inode != previous.inode {
            self.initial = None;
            return None;
        }
        if current.items > previous.items {
            self.initial = None;
            // Renaming a marker in place is not a new arrival.
            let added = current
                .items
                .saturating_sub(previous.items)
                .min(current.entries.saturating_sub(previous.entries));
            return (added > 0)
                .then_some((SystemOpKind::FileTrash, added.min(u32::MAX as u64) as u32));
        }

        // Keep the original count across partial drains. A cancellation,
        // permission loss, ambiguous stream or expiry invalidates the batch.
        let Some(removed) = removals else {
            self.initial = None;
            return None;
        };
        let start = self.initial?;
        // The stream and snapshot both exclude regular Finder markers.
        // A transient marker can appear AND disappear between two polls.
        if current.items != 0 {
            return None;
        }
        if previous.items != 0 && removed < start.items {
            // A directory sample may precede the corresponding OS callback.
            // Reconcile once on the next normal poll, never on a timer alone.
            return None;
        }
        self.initial = None;
        // Every original item needs a distinct direct removal. Extra
        // evidence could be a replacement during the same sampling interval.
        (start.items == removed).then_some((
            SystemOpKind::TrashEmpty,
            start.items.min(u32::MAX as u64) as u32,
        ))
    }
}

extern "C" {
    fn momoyu_trash_start(root: *const c_char) -> *mut c_void;
    fn momoyu_trash_removed(watch: *mut c_void) -> u64;
    fn momoyu_trash_stop(watch: *mut c_void);
}

struct Removals(NonNull<c_void>);

impl Removals {
    fn start(root: &Path) -> Option<Self> {
        let name = CString::new(root.as_os_str().as_bytes()).ok()?;
        // The native stream copies its single root before returning.
        NonNull::new(unsafe { momoyu_trash_start(name.as_ptr()) }).map(Self)
    }

    fn count(&self) -> Option<u64> {
        // Called only by the owner on the monitor thread, never the input hook.
        let n = unsafe { momoyu_trash_removed(self.0.as_ptr()) };
        (n != u64::MAX).then_some(n)
    }
}

impl Drop for Removals {
    fn drop(&mut self) {
        // This token uniquely owns the stream and drains callbacks on drop.
        unsafe { momoyu_trash_stop(self.0.as_ptr()) }
    }
}

#[derive(Default)]
pub(super) struct Monitor {
    tracker: Tracker,
    watch: Option<Removals>,
    deadline: u64,
}

impl Monitor {
    pub(super) fn deadline(&self) -> u64 {
        self.deadline
    }

    pub(super) fn poll(
        &mut self,
        root: &Path,
        request: u64,
        now: u64,
    ) -> io::Result<Option<Event>> {
        let current = match Snapshot::read(root) {
            Ok(sample) => sample,
            Err(err) => {
                *self = Self::default();
                return Err(err);
            }
        };
        if self.deadline != request || now >= request {
            self.watch = None;
            self.tracker.initial = None;
            self.deadline = 0;
            if request <= now {
                return Ok(self.tracker.observe(current, None));
            }
            let (arrival, eligible) = self.tracker.sample_request(current);
            if eligible {
                self.watch = Removals::start(root);
                if self.watch.is_some() {
                    self.deadline = request;
                    self.tracker.begin();
                }
            }
            return Ok(arrival);
        }
        let removed = self.watch.as_ref().and_then(Removals::count);
        let event = self.tracker.observe(current, removed);
        if self.tracker.initial.is_none() {
            self.watch = None;
            self.deadline = 0;
        }
        Ok(event)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use SystemOpKind::{FileTrash, TrashEmpty};

    fn sample(links: u64, markers: u64) -> Snapshot {
        Snapshot {
            inode: 1,
            entries: links - 2,
            items: links - 2 - markers,
        }
    }

    #[test]
    fn markers_are_not_arrivals_and_three_links_is_not_an_empty_baseline() {
        let mut t = Tracker::default();
        assert_eq!(t.observe(sample(2, 0), None), None);
        assert_eq!(t.observe(sample(3, 1), None), None);
        assert_eq!(t.observe(sample(3, 0), None), None); // in-place rename
        assert_eq!(t.observe(sample(2, 0), None), None);
        assert_eq!(t.observe(sample(5, 0), None), Some((FileTrash, 3)));
        t.begin();
        assert_eq!(t.observe(sample(3, 0), Some(2)), None);
        assert_eq!(t.observe(sample(2, 0), Some(3)), Some((TrashEmpty, 3)));
        assert_eq!(t.observe(sample(6, 1), None), Some((FileTrash, 3)));
        t.begin();
        assert_eq!(t.observe(sample(3, 1), Some(3)), Some((TrashEmpty, 3)));
        assert_eq!(t.observe(sample(5, 1), None), Some((FileTrash, 2)));
        t.begin();
        // The two ordinary removals count, the marker removal does not.
        assert_eq!(t.observe(sample(2, 0), Some(2)), Some((TrashEmpty, 2)));
        assert_eq!(t.observe(sample(5, 1), None), Some((FileTrash, 2)));
        t.begin();
        assert_eq!(t.observe(sample(2, 0), Some(3)), None); // excess real removals
    }

    #[test]
    fn partial_drain_keeps_one_request_and_counts_the_whole_batch_once() {
        for markers in [0, 1] {
            let mut t = Tracker::default();
            let s = |n| sample(n + markers, markers);
            assert_eq!(t.observe(s(2), None), None);
            assert_eq!(t.observe(s(7), None), Some((FileTrash, 5)));
            t.begin();
            assert_eq!(t.observe(s(5), Some(2)), None);
            assert_eq!(t.observe(s(5), Some(2)), None);
            assert_eq!(t.observe(s(2), Some(5)), Some((TrashEmpty, 5)));
            assert_eq!(t.observe(s(2), Some(5)), None);
        }
    }

    #[test]
    fn marker_churn_cannot_confirm_an_empty_or_hide_a_real_deletion() {
        let mut t = Tracker::default();
        t.observe(sample(3, 0), None);
        t.begin();
        assert_eq!(t.observe(sample(3, 1), Some(0)), None);
        assert_eq!(t.observe(sample(3, 1), Some(0)), None);
        assert_eq!(t.observe(sample(2, 0), None), None);
        assert_eq!(t.observe(sample(4, 0), None), Some((FileTrash, 2)));
        t.begin();
        assert_eq!(t.observe(sample(5, 1), Some(0)), None);
        assert_eq!(t.observe(sample(4, 1), Some(1)), None);
        assert_eq!(t.observe(sample(3, 1), Some(2)), Some((TrashEmpty, 2)));
    }

    #[test]
    fn cancelled_request_undo_and_unverified_decreases_stay_silent() {
        for links in [&[2, 3, 4, 5, 4, 3, 2][..], &[3, 6, 3], &[2, 6, 2]] {
            let mut t = Tracker::default();
            for (i, &n) in links.iter().enumerate() {
                let event = t.observe(sample(n, 0), None);
                if i > 0 && n < links[i - 1] {
                    assert_eq!(event, None);
                }
            }
        }
        for evidence in [None, Some(0), Some(2)] {
            let mut t = Tracker::default();
            assert_eq!(t.observe(sample(3, 0), None), None);
            t.begin();
            assert_eq!(t.observe(sample(2, 0), evidence), None);
            assert_eq!(t.observe(sample(2, 0), evidence), None);
            assert_eq!(t.observe(sample(2, 0), Some(1)), None);
        }
    }

    #[test]
    fn rearm_and_late_callbacks_never_mix_two_operations() {
        let mut t = Tracker::default();
        t.observe(sample(5, 0), None);
        t.begin();
        assert_eq!(t.observe(sample(3, 0), Some(2)), None);
        assert_eq!(t.observe(sample(4, 0), Some(2)), Some((FileTrash, 1)));
        assert_eq!(t.observe(sample(2, 0), Some(2)), None);
        assert_eq!(t.observe(sample(3, 0), None), Some((FileTrash, 1)));
        t.begin();
        assert_eq!(t.observe(sample(2, 0), Some(0)), None);
        assert_eq!(t.observe(sample(2, 0), Some(1)), Some((TrashEmpty, 1)));
        assert_eq!(t.observe(sample(3, 0), None), Some((FileTrash, 1)));
        t.begin();
        assert_eq!(
            t.observe(
                Snapshot {
                    inode: 2,
                    ..sample(2, 0)
                },
                Some(1)
            ),
            None
        );
    }

    #[test]
    fn request_can_observe_arrivals_or_marker_changes_before_a_verified_drain() {
        for (before, current, expected) in [
            (sample(2, 0), sample(3, 0), Some((FileTrash, 1))),
            (sample(3, 0), sample(6, 1), Some((FileTrash, 2))),
            (sample(3, 0), sample(4, 1), None),
            (sample(4, 1), sample(3, 0), None),
        ] {
            let mut t = Tracker::default();
            t.observe(before, None);
            assert_eq!(t.sample_request(current), (expected, true));
            t.begin();
            assert_eq!(t.observe(current, Some(0)), None);
            assert_eq!(t.observe(sample(2, 0), Some(0)), None);
            assert_eq!(
                t.observe(sample(2, 0), Some(current.items)),
                Some((TrashEmpty, current.items as u32))
            );
            assert_eq!(t.observe(sample(2, 0), Some(current.items)), None);
        }
    }

    #[test]
    fn request_does_not_recover_unseen_deletions_or_ambiguous_changes() {
        for (before, current) in [
            (None, sample(3, 0)),
            (Some(sample(3, 0)), sample(2, 0)), // already empty
            (Some(sample(4, 0)), sample(3, 0)), // already partially drained
            (Some(sample(3, 1)), sample(3, 0)), // marker renamed in place
            (
                Some(sample(3, 0)),
                Snapshot {
                    inode: 2,
                    ..sample(3, 0)
                },
            ),
        ] {
            let mut t = Tracker::default();
            if let Some(s) = before {
                t.observe(s, None);
            }
            assert_eq!(t.sample_request(current), (None, false));
            assert_eq!(t.observe(sample(2, 0), Some(1)), None);
        }
    }

    #[test]
    fn request_poll_keeps_the_arrival_and_arms_before_the_delete() {
        use std::fs;
        let root = std::env::temp_dir().join(format!("momoyu-quick-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let mut m = Monitor::default();
        assert_eq!(m.poll(&root, 0, 0).unwrap(), None);
        fs::File::create_new(root.join("item")).unwrap();
        assert_eq!(m.poll(&root, 8260, 320).unwrap(), Some((FileTrash, 1)));
        assert_eq!(m.deadline(), 8260);
        assert_eq!(m.poll(&root, 8260, 340).unwrap(), None);
        assert_eq!(m.poll(&root, 0, 360).unwrap(), None);
        assert_eq!(m.deadline(), 0);
        fs::File::create_new(root.join(".DS_Store")).unwrap();
        assert_eq!(m.poll(&root, 8400, 420).unwrap(), None);
        assert_eq!(m.deadline(), 8400);
        fs::remove_file(root.join("item")).unwrap();
        for _ in 0..100 {
            if m.watch.as_ref().unwrap().count() == Some(1) {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        assert_eq!(m.poll(&root, 8400, 2500).unwrap(), Some((TrashEmpty, 1)));
        assert_eq!(m.poll(&root, 0, 3000).unwrap(), None);
        fs::remove_file(root.join(".DS_Store")).unwrap();
        fs::remove_dir(root).unwrap();
    }

    #[test]
    fn recursive_events_only_prove_their_own_top_level_removals() {
        use std::{fs, os::unix::fs::symlink, thread, time::Duration};
        let root = std::env::temp_dir().join(format!("momoyu-tree-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let mut m = Monitor::default();
        assert_eq!(m.poll(&root, 0, 0).unwrap(), None);
        let folder = root.join("one");
        let nested = folder.join("inside");
        fs::create_dir(&folder).unwrap();
        fs::create_dir(&nested).unwrap();
        fs::File::create_new(nested.join(".hidden")).unwrap();
        fs::File::create_new(folder.join("child")).unwrap();
        fs::File::create_new(root.join("one-more")).unwrap();
        symlink("one", root.join(".link")).unwrap();
        assert_eq!(m.poll(&root, 0, 1).unwrap(), Some((FileTrash, 3)));
        assert_eq!(m.poll(&root, 8000, 2).unwrap(), None);
        assert_eq!(m.deadline(), 8000);
        fs::remove_file(nested.join(".hidden")).unwrap();
        fs::remove_dir(&nested).unwrap();
        fs::remove_file(folder.join("child")).unwrap();
        fs::remove_file(root.join(".link")).unwrap();
        // Wait for an actual callback, not a fixed delivery delay. The three
        // descendant events must not prove a removal of their parent.
        let await_count = |m: &Monitor, expected| {
            let watch = m.watch.as_ref().unwrap();
            for _ in 0..100 {
                if watch.count() == Some(expected) {
                    return;
                }
                thread::sleep(Duration::from_millis(20));
            }
            assert_eq!(watch.count(), Some(expected));
        };
        await_count(&m, 1);
        assert_eq!(m.poll(&root, 8000, 2100).unwrap(), None);
        fs::remove_dir(&folder).unwrap();
        fs::remove_file(root.join("one-more")).unwrap();
        await_count(&m, 3);
        assert_eq!(m.poll(&root, 8000, 4200).unwrap(), Some((TrashEmpty, 3)));
        assert_eq!(m.poll(&root, 8000, 4600).unwrap(), None);
        fs::remove_dir(&root).unwrap();
    }

    #[test]
    fn hidden_items_count_and_a_lost_directory_resets_the_baseline() {
        use std::fs;
        let path = std::env::temp_dir().join(format!("momoyu-bin-{}", std::process::id()));
        fs::create_dir(&path).unwrap();
        let mut m = Monitor::default();
        assert_eq!(m.poll(&path, 0, 0).unwrap(), None);
        for marker in [".DS_Store", ".localized"] {
            fs::File::create(path.join(marker)).unwrap();
            assert_eq!(m.poll(&path, 0, 1).unwrap(), None);
        }
        fs::File::create(path.join(".legal")).unwrap();
        assert_eq!(m.poll(&path, 0, 2).unwrap(), Some((FileTrash, 1)));
        assert!(m.poll(&path.join("missing"), 0, 3).is_err());
        assert_eq!(m.deadline(), 0);
        fs::File::create(path.join("ordinary")).unwrap();
        assert_eq!(m.poll(&path, 0, 4).unwrap(), None);
        for name in [".DS_Store", ".localized", ".legal", "ordinary"] {
            fs::remove_file(path.join(name)).unwrap();
        }
        fs::remove_dir(path).unwrap();
    }
}
