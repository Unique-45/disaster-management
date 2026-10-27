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

  /// Default configuration for local development and demos
  factory AppConfig.development({bool useMock = true}) {
    return AppConfig(
      environment: Environment.development,
      // Default to 10.0.2.2 for Android emulator, or localhost for desktop/web
      apiBaseUrl: 'http://10.0.2.2:3000/api',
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
