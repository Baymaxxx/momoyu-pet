// A short-lived witness for a single Finder empty request. No event paths
// are inspected or retained. A rename may be Put Back, even at count zero.
#include <CoreServices/CoreServices.h>
#include <stdatomic.h>
#include <stdlib.h>

typedef struct {
    FSEventStreamRef stream;
    dispatch_queue_t queue;
    atomic_uint_fast64_t removed;
} TrashRemovals;

static void observe(ConstFSEventStreamRef stream, void *context, size_t n,
                    void *unused_paths, const FSEventStreamEventFlags flags[],
                    const FSEventStreamEventId ids[]) {
    (void)stream;
    (void)unused_paths;
    (void)ids;
    TrashRemovals *watch = context;
    const unsigned uncertain = kFSEventStreamEventFlagMustScanSubDirs |
        kFSEventStreamEventFlagUserDropped | kFSEventStreamEventFlagKernelDropped |
        kFSEventStreamEventFlagEventIdsWrapped | kFSEventStreamEventFlagRootChanged |
        kFSEventStreamEventFlagMount | kFSEventStreamEventFlagUnmount;
    uint64_t count = atomic_load(&watch->removed);
    if (count == UINT64_MAX) return;
    for (size_t i = 0; i < n; i++) {
        // A preceding move INTO the bin can coalesce into the removal
        // (ItemRenamed | ItemRemoved). Put Back alone has no removal.
        if ((flags[i] & uncertain) ||
            ((flags[i] & kFSEventStreamEventFlagItemRenamed) &&
             !(flags[i] & kFSEventStreamEventFlagItemRemoved))) {
            count = UINT64_MAX;
            break;
        }
        if (flags[i] & kFSEventStreamEventFlagItemRemoved) count++;
    }
    atomic_store(&watch->removed, count);
}

static void drain(void *unused) { (void)unused; }

void momoyu_trash_stop(TrashRemovals *watch) {
    FSEventStreamStop(watch->stream);
    FSEventStreamInvalidate(watch->stream);
    // The monitor is never on this serial queue. Drain outstanding callbacks
    // before releasing their context.
    dispatch_sync_f(watch->queue, NULL, drain);
    FSEventStreamRelease(watch->stream);
    dispatch_release(watch->queue);
    free(watch);
}

uint64_t momoyu_trash_removed(const TrashRemovals *watch) {
    return atomic_load(&watch->removed);
}

TrashRemovals *momoyu_trash_start(const char *root) {
    CFStringRef path = CFStringCreateWithFileSystemRepresentation(NULL, root);
    if (!path) return NULL;
    CFArrayRef paths = CFArrayCreate(NULL, (const void **)&path, 1, &kCFTypeArrayCallBacks);
    CFRelease(path);
    if (!paths) return NULL;
    TrashRemovals *watch = calloc(1, sizeof(*watch));
    if (watch) {
        atomic_init(&watch->removed, 0);
        FSEventStreamContext ctx = { .info = watch };
        watch->stream = FSEventStreamCreate(NULL, observe, &ctx, paths,
            kFSEventStreamEventIdSinceNow, 0.05,
            kFSEventStreamCreateFlagFileEvents | kFSEventStreamCreateFlagWatchRoot);
    }
    CFRelease(paths);
    if (!watch || !watch->stream) {
        free(watch);
        return NULL;
    }
    watch->queue = dispatch_queue_create("momoyu.trash.removals", DISPATCH_QUEUE_SERIAL);
    FSEventStreamSetDispatchQueue(watch->stream, watch->queue);
    if (!FSEventStreamStart(watch->stream)) {
        FSEventStreamInvalidate(watch->stream);
        FSEventStreamRelease(watch->stream);
        dispatch_release(watch->queue);
        free(watch);
        return NULL;
    }
    return watch;
}
