import Flutter
import UIKit
import Security

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    let channel = FlutterMethodChannel(
      name: "resq/citizen_credentials",
      binaryMessenger: engineBridge.applicationRegistrar.messenger()
    )
    channel.setMethodCallHandler { call, result in
      guard let args = call.arguments as? [String: String],
            let origin = args["origin"], !origin.isEmpty, origin.count <= 512 else {
        result(Self.storageError())
        return
      }
      let key: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.resq.citizen-session",
        kSecAttrAccount as String: origin
      ]
      switch call.method {
      case "read":
        var query = key
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var data: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &data)
        if status == errSecItemNotFound {
          result(nil)
        } else if status == errSecSuccess, let bytes = data as? Data,
                  let token = String(data: bytes, encoding: .utf8) {
          result(token)
        } else {
          result(Self.storageError())
        }
      case "write":
        guard let token = args["value"],
              (origin.hasSuffix("/offline-owner") ? token.range(of: "^[a-f0-9-]{36}/[a-f0-9]{64}$", options: .regularExpression) != nil : token.count == 43) else {
          result(Self.storageError())
          return
        }
        let attributes: [String: Any] = [
          kSecValueData as String: Data(token.utf8),
          kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        ]
        var status = SecItemUpdate(key as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
          status = SecItemAdd(key.merging(attributes) { _, new in new } as CFDictionary, nil)
        }
        result(status == errSecSuccess ? nil : Self.storageError())
      case "delete":
        let status = SecItemDelete(key as CFDictionary)
        result(status == errSecSuccess || status == errSecItemNotFound ? nil : Self.storageError())
      default:
        result(FlutterMethodNotImplemented)
      }
    }
  }

  private static func storageError() -> FlutterError {
    FlutterError(code: "CREDENTIAL_STORAGE_UNAVAILABLE", message: "Secure credential storage failed.", details: nil)
  }
}
