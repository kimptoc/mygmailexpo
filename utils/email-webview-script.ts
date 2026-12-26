// Scales emails that are wider than the screen down to fit, then reports the
// rendered height of an email's HTML body back to the host so the
// surrounding scroll container can be sized to fit the whole email. Used both
// by the native WebView (channel: 'native') and the web iframe (channel:
// 'parent').
//
// Height is re-reported as async content (images, fonts, late reflows) settles,
// so long or slow-loading emails don't get clipped before the user can scroll to
// the bottom. The image load/error listeners are essential: a large image that
// finishes loading after the last timeout otherwise leaves the container too
// short, hiding everything below it.
export type EmailHeightChannel = 'native' | 'parent';

const POST_NATIVE = `
      function postNative(message) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(message));
        }
      }`;

// The WebView is as tall as the email and sits inside the screen's ScrollView,
// which takes over two-finger drags before the WebView's own zoom sees them.
// So the page handles the pinch: it asks the host to pause scrolling, previews
// with a transform, then commits a real zoom that the host resizes to fit.
const PINCH_ZOOM = `
      var MAX_USER_ZOOM = 4;
      var pinch = null;
      var pinchScrollBy = 0;
      var lastCanPan = false;
      function reportCanPan(canPan) {
        if (canPan === lastCanPan) return;
        lastCanPan = canPan;
        postNative({ type: 'emailPan', canPan: canPan });
      }
      function touchDistance(touches) {
        return Math.hypot(
          touches[0].clientX - touches[1].clientX,
          touches[0].clientY - touches[1].clientY
        );
      }
      function onPinchStart(event) {
        if (event.touches.length !== 2) return;
        event.preventDefault();
        if (pinch) return;
        pinch = {
          distance: touchDistance(event.touches) || 1,
          x: (event.touches[0].clientX + event.touches[1].clientX) / 2,
          y: (event.touches[0].clientY + event.touches[1].clientY) / 2,
          ratio: 1
        };
        pinching = true;
        postNative({ type: 'emailPinch', active: true });
      }
      function onPinchMove(event) {
        if (!pinch || event.touches.length < 2) return;
        event.preventDefault();
        var zoom = userZoom * touchDistance(event.touches) / pinch.distance;
        pinch.ratio = Math.min(MAX_USER_ZOOM, Math.max(1, zoom)) / userZoom;
        // Scaling <html> leaves the email's own body styles alone.
        root.style.transformOrigin = (pinch.x + root.scrollLeft) + 'px ' + pinch.y + 'px';
        root.style.transform = 'scale(' + pinch.ratio + ')';
      }
      function onPinchEnd(event) {
        if (!pinch || event.touches.length >= 2) return;
        var ended = pinch;
        var contentX = root.scrollLeft + ended.x;
        pinch = null;
        pinching = false;
        root.style.transform = '';
        root.style.transformOrigin = '';
        userZoom = Math.max(1, userZoom * ended.ratio);
        postNative({ type: 'emailPinch', active: false });
        // Sent with the new height so the host can keep the pinched spot still.
        pinchScrollBy = ended.y * (ended.ratio - 1);
        reportHeight();
        pinchScrollBy = 0;
        root.scrollLeft = contentX * ended.ratio - ended.x;
      }
      // Emails can carry their own viewport tag. Without a minimum scale the
      // browser grows its viewport to fit zoomed content, and it can't be panned.
      Array.prototype.forEach.call(document.querySelectorAll('meta[name="viewport"]'), function (meta) {
        meta.setAttribute('content', 'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0');
      });
      setStyle(root, 'touch-action', 'pan-x pan-y');
      document.addEventListener('touchstart', onPinchStart, { passive: false });
      document.addEventListener('touchmove', onPinchMove, { passive: false });
      document.addEventListener('touchend', onPinchEnd);
      document.addEventListener('touchcancel', onPinchEnd);`;

export function getEmailWebViewInjectedJavaScript(
  channel: EmailHeightChannel = 'native'
): string {
  const postMessage =
    channel === 'native'
      ? `postNative({ type: 'iframeHeight', height: h, scrollBy: pinchScrollBy });`
      : `window.parent.postMessage({ type: 'iframeHeight', height: h }, '*');`;

  return `
    (function() {
      var MIN_FIT_SCALE = 0.25;
      var root = document.documentElement;
      var body = document.body;
      var fitScale = 1;
      var userZoom = 1;
      var pinching = false;
      var lastHeight = 0;
      var lastLayout = '';
      ${channel === 'native' ? POST_NATIVE : ''}
      function setStyle(element, name, value) {
        element.style.setProperty(name, value, 'important');
      }
      function applyScale(availableWidth, scale, zoom) {
        // <body> fills <html>, so it lays out at availableWidth / scale.
        setStyle(root, 'width', availableWidth * zoom + 'px');
        setStyle(body, 'zoom', String(scale * zoom));
      }
      // Newsletters are often built at a fixed width (600px or so) that can't
      // reflow. Lay those out at the width they need and scale the result down.
      function fitToWidth() {
        var availableWidth = root.clientWidth;
        if (!body || !availableWidth) return;
        var scrollLeft = root.scrollLeft;
        setStyle(root, 'max-width', 'none');
        setStyle(body, 'width', 'auto');
        setStyle(body, 'max-width', 'none');
        setStyle(body, 'min-width', '0');
        // <html> does the clipping; a clipping <body> would hide the true width.
        setStyle(body, 'overflow', 'visible');
        var scale = 1;
        var previousScale = 1;
        var previousWidth = Infinity;
        for (var i = 0; i < 4; i++) {
          applyScale(availableWidth, scale, 1);
          var contentWidth = root.scrollWidth;
          if (contentWidth <= availableWidth + 1) break;
          if (contentWidth >= previousWidth - 1) {
            // The overflow is relative to the page width, so scaling can't fix it.
            scale = previousScale;
            break;
          }
          previousScale = scale;
          previousWidth = contentWidth;
          scale = Math.max(MIN_FIT_SCALE, scale * availableWidth / contentWidth);
        }
        fitScale = scale;
        applyScale(availableWidth, fitScale, userZoom);
        // Anything still wider than the screen can be reached by panning.
        var canPan = root.scrollWidth > availableWidth + 1;
        setStyle(root, 'overflow-x', canPan ? 'auto' : 'hidden');
        ${channel === 'native' ? 'reportCanPan(canPan);' : ''}
        root.scrollLeft = scrollLeft;
      }
      function reportHeight() {
        if (pinching) return;
        fitToWidth();
        // scrollHeight is never less than the frame's own height, so it can't
        // tell the host to shrink. Use the content box when the layout changes.
        var h = Math.ceil(root.getBoundingClientRect().height);
        var layout = [root.clientWidth, fitScale, userZoom, h].join('|');
        if (root.scrollHeight > root.clientHeight) h = Math.max(h, root.scrollHeight);
        if (layout === lastLayout) h = Math.max(h, lastHeight);
        lastLayout = layout;
        if (h > 0 && h !== lastHeight) {
          lastHeight = h;
          ${postMessage}
        }
      }
      function watchImages() {
        Array.prototype.forEach.call(document.images, function (img) {
          if (!img.complete) {
            img.addEventListener('load', reportHeight);
            img.addEventListener('error', reportHeight);
          }
        });
      }
      ${channel === 'native' ? PINCH_ZOOM : ''}
      reportHeight();
      setTimeout(reportHeight, 300);
      setTimeout(reportHeight, 1000);
      setTimeout(reportHeight, 2000);
      setTimeout(reportHeight, 4000);
      window.addEventListener('load', function () { watchImages(); reportHeight(); });
      window.addEventListener('resize', reportHeight);
      watchImages();
      if (typeof ResizeObserver !== 'undefined') {
        var ro = new ResizeObserver(reportHeight);
        ro.observe(document.documentElement);
        if (document.body) ro.observe(document.body);
        window.addEventListener('unload', function () { ro.disconnect(); });
      }
    })();
    true;
  `;
}
