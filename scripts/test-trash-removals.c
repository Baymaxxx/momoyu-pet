// Exercise the actual callback with synthetic event order and IDs. No stream
// or directory contents are needed. The test runner supplies an empty root.
#include "../src-tauri/native/trash_removals.c"
#include <assert.h>
#include <stdio.h>

static uint64_t send_event(TrashRemovals *w, const char *suffix, unsigned flags, uint64_t id) {
    char path[PATH_MAX];
    int n = snprintf(path, sizeof(path), "%s%s", w->root, suffix);
    assert(n >= 0 && n < (int)sizeof(path));
    char *paths[] = {path};
    FSEventStreamEventId ids[] = {id};
    observe(NULL, w, 1, paths, &flags, ids);
    return momoyu_trash_removed(w);
}

int main(int argc, char **argv) {
    assert(argc == 2);
    const unsigned rm = kFSEventStreamEventFlagItemRemoved;
    const unsigned dir = kFSEventStreamEventFlagItemIsDir;
    const unsigned file = kFSEventStreamEventFlagItemIsFile;
    const unsigned link = kFSEventStreamEventFlagItemIsSymlink;
    const unsigned move = kFSEventStreamEventFlagItemRenamed;
    TrashRemovals *w = new_watch(argv[1]);
    assert(w);
    assert(send_event(w, "-sibling/file", rm, 1) == 0);
    assert(send_event(w, "/one/child", rm, 2) == 0);
    assert(send_event(w, "/one/sub/.hidden", move, 3) == 0);
    assert(send_event(w, "/one/", rm | dir, 17) == 1);
    assert(send_event(w, "/one/child2", rm, 18) == 1);
    assert(send_event(w, "/one", rm | dir, 17) == 1);
    assert(send_event(w, "/one", rm | dir, 19) == 1);
    assert(send_event(w, "/one-more", rm | file, 6) == 2);
    assert(send_event(w, "/.legal", rm | move | file, 5) == 3);
    assert(send_event(w, "/.DS_Store", rm | file, 20) == 3);
    assert(send_event(w, "/.localized", rm | file, 21) == 3);
    assert(send_event(w, "/.localized.txt", rm | file, 22) == 4);
    assert(send_event(w, "/.localized", rm | link, 23) == 5);
    assert(send_event(w, "/.DS_Store", rm | dir, 24) == 6);
    assert(send_event(w, "/other", rm | file, 6) == UINT64_MAX);
    assert(send_event(w, "/later", rm, 30) == UINT64_MAX);
    release_watch(w);

    // Arrival order is not creation order. Separate creation after the
    // first removal is not a replay, even if the path was reused.
    const unsigned create = kFSEventStreamEventFlagItemCreated;
    w = new_watch(argv[1]);
    assert(send_event(w, "/one", create | rm | dir, 10) == 1);
    assert(send_event(w, "/one", create | dir, 4) == 1);
    assert(send_event(w, "/.DS_Store", create | file, 11) == 1);
    assert(send_event(w, "/one", create | file, 12) == UINT64_MAX);
    release_watch(w);
    w = new_watch(argv[1]);
    assert(send_event(w, "/new", create | file, 30) == 0);
    assert(send_event(w, "/old", rm | dir, 20) == UINT64_MAX);
    release_watch(w);
    w = new_watch(argv[1]);
    assert(send_event(w, "/a", rm, 0) == UINT64_MAX);
    release_watch(w);

    const unsigned losses[] = {
        kFSEventStreamEventFlagMustScanSubDirs, kFSEventStreamEventFlagUserDropped,
        kFSEventStreamEventFlagKernelDropped, kFSEventStreamEventFlagEventIdsWrapped,
        kFSEventStreamEventFlagRootChanged, kFSEventStreamEventFlagMount,
        kFSEventStreamEventFlagUnmount
    };
    for (size_t i = 0; i < sizeof(losses) / sizeof(losses[0]); i++) {
        w = new_watch(argv[1]);
        assert(send_event(w, "/dir", rm, 7) == 1);
        assert(send_event(w, "/dir/late", losses[i], 8) == UINT64_MAX);
        release_watch(w);
    }
    w = new_watch(argv[1]);
    assert(send_event(w, "/back", move, 11) == UINT64_MAX);
    assert(send_event(w, "/back", rm, 12) == UINT64_MAX);
    release_watch(w);
    w = new_watch(argv[1]);
    assert(send_event(w, "/", rm | dir, 3) == UINT64_MAX);
    release_watch(w);
    w = new_watch(argv[1]);
    observe(NULL, w, 1, NULL, &rm, NULL);
    assert(momoyu_trash_removed(w) == UINT64_MAX);
    release_watch(w);
    return 0;
}
