using System.Runtime.InteropServices;
using UnityEngine;

public static class NativeAPI
{
#if UNITY_IOS && !UNITY_EDITOR
    [DllImport("__Internal")]
    public static extern void sendMessageToMobileApp(string message);
#endif
#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")]
    public static extern void RaceSendToHost(string message);
#endif
}

/// The single entry point between React Native and Unity. React Native posts JSON to
/// GameObject "RaceBridge", method "OnMessage". Unity never decides race state (ADR 0001).
public class RaceBridge : MonoBehaviour
{
    [System.Serializable] class Error { public int v = RaceMessages.Version; public string type = "error"; public string message; }

    void Awake()
    {
        Screen.fullScreen = false;
        // Any uncaught exception hands the Ride to the 2D strip for the rest of the session.
        // Subscribed first, so a failure while the director builds the world is reported too.
        Application.logMessageReceived += (message, stack, type) =>
        {
            if (type != LogType.Exception) return;
            failed = true;
            Send(JsonUtility.ToJson(new Error { message = message }));
        };
        RaceMessages.Outgoing += Send;
        if (!FindAnyObjectByType<RaceDirector>()) new GameObject("RaceDirector").AddComponent<RaceDirector>();
    }

    bool failed;

    void OnDestroy() => RaceMessages.Outgoing -= Send;

    void Start() { if (!failed) Send($"{{\"v\":{RaceMessages.Version},\"type\":\"ready\"}}"); }

    public void OnMessage(string json) => RaceMessages.Receive(json);

    public static void Send(string json)
    {
        if (Application.platform == RuntimePlatform.Android)
        {
            using var jc = new AndroidJavaClass("com.azesmwayreactnativeunity.ReactNativeUnityViewManager");
            jc.CallStatic("sendMessageToMobileApp", json);
        }
#if UNITY_IOS && !UNITY_EDITOR
        else if (Application.platform == RuntimePlatform.IPhonePlayer) NativeAPI.sendMessageToMobileApp(json);
#endif
#if UNITY_WEBGL && !UNITY_EDITOR
        else if (Application.platform == RuntimePlatform.WebGLPlayer) NativeAPI.RaceSendToHost(json);
#endif
        else Debug.Log($"[RaceBridge] → RN {json}");
    }
}
