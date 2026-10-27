/// Shared enums strictly matching README §6.3
library;

enum SyncState {
  localOnly,
  pending,
  sending,
  serverAcknowledged,
  retryRequired,
  failedPermanently;

  String get label {
    switch (this) {
      case SyncState.localOnly:
        return 'Saved on this device';
      case SyncState.pending:
        return 'Waiting to sync';
      case SyncState.sending:
        return 'Sending to server';
      case SyncState.serverAcknowledged:
        return 'Received by server';
      case SyncState.retryRequired:
        return 'Sync failed — retry available';
      case SyncState.failedPermanently:
        return 'Submission failed permanently';
    }
  }

  static SyncState fromString(String? value) {
    if (value == null) return SyncState.localOnly;
    return switch (value.toUpperCase()) {
      'LOCAL_ONLY' => SyncState.localOnly,
      'PENDING' => SyncState.pending,
      'SENDING' => SyncState.sending,
      'SERVER_ACKNOWLEDGED' => SyncState.serverAcknowledged,
      'RETRY_REQUIRED' => SyncState.retryRequired,
      'FAILED_PERMANENTLY' => SyncState.failedPermanently,
      _ => SyncState.localOnly,
    };
  }

  String toApiString() {
    return switch (this) {
      SyncState.localOnly => 'LOCAL_ONLY',
      SyncState.pending => 'PENDING',
      SyncState.sending => 'SENDING',
      SyncState.serverAcknowledged => 'SERVER_ACKNOWLEDGED',
      SyncState.retryRequired => 'RETRY_REQUIRED',
      SyncState.failedPermanently => 'FAILED_PERMANENTLY',
    };
  }
}

enum FreshnessState {
  current,
  cached,
  stale,
  expired,
  unknown;

  String get label {
    switch (this) {
      case FreshnessState.current:
        return 'Current';
      case FreshnessState.cached:
        return 'Cached';
      case FreshnessState.stale:
        return 'Stale data';
      case FreshnessState.expired:
        return 'Expired';
      case FreshnessState.unknown:
        return 'Freshness unknown';
    }
  }

  static FreshnessState fromString(String? value) {
    if (value == null) return FreshnessState.unknown;
    return switch (value.toUpperCase()) {
      'CURRENT' => FreshnessState.current,
      'CACHED' => FreshnessState.cached,
      'STALE' => FreshnessState.stale,
      'EXPIRED' => FreshnessState.expired,
      _ => FreshnessState.unknown,
    };
  }

  String toApiString() {
    return switch (this) {
      FreshnessState.current => 'CURRENT',
      FreshnessState.cached => 'CACHED',
      FreshnessState.stale => 'STALE',
      FreshnessState.expired => 'EXPIRED',
      FreshnessState.unknown => 'UNKNOWN',
    };
  }
}

enum ConnectivityStatus {
  online,
  offline,
  uncertain;

  String get label {
    switch (this) {
      case ConnectivityStatus.online:
        return 'Online';
      case ConnectivityStatus.offline:
        return 'Offline';
      case ConnectivityStatus.uncertain:
        return 'Connection Uncertain';
    }
  }
}
