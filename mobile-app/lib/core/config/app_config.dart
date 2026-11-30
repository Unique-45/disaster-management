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
  /// Pass `--dart-define=BACKEND_URL=http://<IP>:3000/api`
  /// Defaults to Mac Wi-Fi IP `http://192.168.0.101:3000/api` for physical Android phones
  static const String defaultDevelopmentBaseUrl = String.fromEnvironment(
    'BACKEND_URL',
    defaultValue: 'http://192.168.0.101:3000/api',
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
