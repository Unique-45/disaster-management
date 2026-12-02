enum Environment { development, staging, production }

class AppConfig {
  final Environment environment;
  final String apiBaseUrl;
  final bool useMockRepositories;
  final bool enableDebugLogging;

  const AppConfig({
    required this.environment,
    required this.apiBaseUrl,
    required this.useMockRepositories,
    this.enableDebugLogging = true,
  });

  /// Configurable default URL for local development:
  /// Pass `--dart-define=BACKEND_URL=https://<host>/api` (or LAN `http://<IP>:3000/api` in debug).
  /// For Android emulators pass `--dart-define=BACKEND_URL=http://10.0.2.2:3000/api` explicitly.
  static const String defaultDevelopmentBaseUrl = String.fromEnvironment(
    'BACKEND_URL',
    defaultValue: 'http://127.0.0.1:3000/api',
  );

  /// Default configuration for local development and demos
  factory AppConfig.development({bool useMock = false, String? baseUrl}) {
    return AppConfig(
      environment: Environment.development,
      apiBaseUrl: baseUrl ?? defaultDevelopmentBaseUrl,
      useMockRepositories: useMock,
      enableDebugLogging: true,
    );
  }

  factory AppConfig.production({required String baseUrl}) {
    return AppConfig(
      environment: Environment.production,
      apiBaseUrl: baseUrl,
      useMockRepositories: false,
      enableDebugLogging: false,
    );
  }

  AppConfig copyWith({
    Environment? environment,
    String? apiBaseUrl,
    bool? useMockRepositories,
    bool? enableDebugLogging,
  }) {
    return AppConfig(
      environment: environment ?? this.environment,
      apiBaseUrl: apiBaseUrl ?? this.apiBaseUrl,
      useMockRepositories: useMockRepositories ?? this.useMockRepositories,
      enableDebugLogging: enableDebugLogging ?? this.enableDebugLogging,
    );
  }
}
