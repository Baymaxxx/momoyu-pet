// A short-lived witness for a single Finder empty request. APFS nlink
// measures direct children, whereas FileEvents reports the entire subtree.
#include <CoreServices/CoreServices.h>
#include <CommonCrypto/CommonHMAC.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

typedef struct {
    FSEventStreamRef stream;
    dispatch_queue_t queue;
    atomic_uint_fast64_t removed;
    // Only the serial callback accesses these after startup. Never store
    // child paths or open the event targets (which may be symlinks).
    char *root;
    size_t root_len;
    bool case_insensitive;
    unsigned char salt[32];
    CFMutableDictionaryRef events;
    CFMutableSetRef items;
    FSEventStreamEventId first_removal;
    FSEventStreamEventId last_creation;
} TrashRemovals;

static void release_watch(TrashRemovals *watch) {
    if (watch->events) CFRelease(watch->events);
    if (watch->items) CFRelease(watch->items);
    free(watch->root);
    free(watch);
}

static TrashRemovals *new_watch(const char *root) {
    TrashRemovals *watch = calloc(1, sizeof(*watch));
    if (!watch) return NULL;
    atomic_init(&watch->removed, 0);
    watch->first_removal = UINT64_MAX;
    watch->root = realpath(root, NULL);
    watch->events = CFDictionaryCreateMutable(NULL, 0, &kCFTypeDictionaryKeyCallBacks,
                                              &kCFTypeDictionaryValueCallBacks);
    watch->items = CFSetCreateMutable(NULL, 0, &kCFTypeSetCallBacks);
    if (!watch->root || !watch->events || !watch->items) {
        release_watch(watch);
        return NULL;
    }
    watch->root_len = strlen(watch->root);
    watch->case_insensitive = pathconf(watch->root, _PC_CASE_SENSITIVE) == 0;
    arc4random_buf(watch->salt, sizeof(watch->salt));
    return watch;
}

// Replay may cross callbacks or arrive out of order. A high-water mark
// would lose earlier siblings. Retain only per-request, opaque identities.
static bool record_removal(TrashRemovals *watch, const char *child, size_t len,
                           FSEventStreamEventId id) {
    unsigned char digest[32];
    CCHmac(kCCHmacAlgSHA256, watch->salt, sizeof(watch->salt), child, len, digest);
    CFDataRef item = CFDataCreate(NULL, digest, sizeof(digest));
    CFNumberRef event = CFNumberCreate(NULL, kCFNumberSInt64Type, &id);
    bool valid = item && event;
    if (valid) {
        const void *prior = CFDictionaryGetValue(watch->events, event);
        if (prior) {
            valid = CFEqual(prior, item);
        } else if (CFDictionaryGetCount(watch->events) >= 16384) {
            valid = false; // No eviction or guessing on an oversized batch.
        } else {
            CFDictionarySetValue(watch->events, event, item);
            CFSetAddValue(watch->items, item);
        }
    }
    if (event) CFRelease(event);
    if (item) CFRelease(item);
    return valid;
}

static bool is_marker(const TrashRemovals *watch, const char *child, unsigned flags) {
    if (!(flags & kFSEventStreamEventFlagItemIsFile) ||
        (flags & (kFSEventStreamEventFlagItemIsDir | kFSEventStreamEventFlagItemIsSymlink)))
        return false;
    // Match the two fixed lstat probes in Snapshot, including case on APFS.
    return watch->case_insensitive
        ? !strcasecmp(child, ".DS_Store") || !strcasecmp(child, ".localized")
        : !strcmp(child, ".DS_Store") || !strcmp(child, ".localized");
}

static void observe(ConstFSEventStreamRef stream, void *context, size_t n,
                    void *event_paths, const FSEventStreamEventFlags flags[],
                    const FSEventStreamEventId ids[]) {
    (void)stream;
    TrashRemovals *watch = context;
    char **paths = event_paths;
    const unsigned uncertain = kFSEventStreamEventFlagMustScanSubDirs |
        kFSEventStreamEventFlagUserDropped | kFSEventStreamEventFlagKernelDropped |
        kFSEventStreamEventFlagEventIdsWrapped | kFSEventStreamEventFlagRootChanged |
        kFSEventStreamEventFlagMount | kFSEventStreamEventFlagUnmount;
    if (atomic_load(&watch->removed) == UINT64_MAX) return;
    for (size_t i = 0; i < n; i++) {
        // Stream loss invalidates the entire request, even on a descendant.
        if ((flags[i] & uncertain) || !paths || !paths[i] || paths[i][0] != '/') goto invalid;
        const char *path = paths[i];
        if (strncmp(path, watch->root, watch->root_len)) continue;
        const char *child = path + watch->root_len;
        if (!*child || !strcmp(child, "/")) {
            if (flags[i] & (kFSEventStreamEventFlagItemRemoved | kFSEventStreamEventFlagItemRenamed))
                goto invalid;
            continue;
        }
        if (*child++ != '/') continue; // A sibling can share the root prefix.
        size_t len = strlen(child);
        if (len && child[len - 1] == '/') len--;
        if (!len || *child == '/' || (len == 1 && *child == '.') ||
            (len == 2 && !strncmp(child, "..", 2))) goto invalid;
        if (memchr(child, '/', len)) continue;
        // A preceding move INTO the bin can coalesce into the removal.
        // A top-level rename alone can be Put Back, even at count zero.
        const bool removed = flags[i] & kFSEventStreamEventFlagItemRemoved;
        if (!removed && (flags[i] & kFSEventStreamEventFlagItemRenamed)) goto invalid;
        if (is_marker(watch, child, flags[i])) continue;
        if (!removed && !(flags[i] & kFSEventStreamEventFlagItemCreated)) continue;
        if (!ids || !ids[i]) goto invalid;
        if (removed) {
            if (!record_removal(watch, child, len, ids[i])) goto invalid;
            if (ids[i] < watch->first_removal) watch->first_removal = ids[i];
        } else if (ids[i] > watch->last_creation) {
            // A separate creation after the drain began is a new operation,
            // even if it reuses the exact name. Compare system IDs rather
            // than delivery order. Created|Removed alone has no creation time.
            watch->last_creation = ids[i];
        }
        if (watch->last_creation >= watch->first_removal) goto invalid;
    }
    atomic_store(&watch->removed, CFSetGetCount(watch->items));
    return;
invalid:
    atomic_store(&watch->removed, UINT64_MAX);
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
    release_watch(watch);
}

uint64_t momoyu_trash_removed(const TrashRemovals *watch) {
    return atomic_load(&watch->removed);
}

TrashRemovals *momoyu_trash_start(const char *root) {
    TrashRemovals *watch = new_watch(root);
    if (!watch) return NULL;
    CFStringRef path = CFStringCreateWithFileSystemRepresentation(NULL, watch->root);
    if (path) {
        CFArrayRef paths = CFArrayCreate(NULL, (const void **)&path, 1, &kCFTypeArrayCallBacks);
        CFRelease(path);
        if (paths) {
            FSEventStreamContext ctx = { .info = watch };
            watch->stream = FSEventStreamCreate(NULL, observe, &ctx, paths,
                kFSEventStreamEventIdSinceNow, 0.05,
                kFSEventStreamCreateFlagFileEvents | kFSEventStreamCreateFlagWatchRoot);
            CFRelease(paths);
        }
    }
    if (!watch->stream) {
        release_watch(watch);
        return NULL;
    }
    watch->queue = dispatch_queue_create("momoyu.trash.removals", DISPATCH_QUEUE_SERIAL);
    FSEventStreamSetDispatchQueue(watch->stream, watch->queue);
    if (!FSEventStreamStart(watch->stream)) {
        FSEventStreamInvalidate(watch->stream);
        FSEventStreamRelease(watch->stream);
        dispatch_release(watch->queue);
        release_watch(watch);
        return NULL;
    }
    return watch;
}
