mergeInto(LibraryManager.library, {
  // Sends a JSON string from Unity to the page hosting the race iframe (src/race/UnityLayer.web.tsx).
  RaceSendToHost: function (ptr) {
    var message = UTF8ToString(ptr);
    if (window.parent && window.parent !== window) window.parent.postMessage({ source: 'race-unity', message: message }, window.location.origin);
  },
});
