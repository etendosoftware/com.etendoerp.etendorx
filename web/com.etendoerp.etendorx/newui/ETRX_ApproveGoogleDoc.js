/*
 * New UI adaptation of the client logic of: ApproveGoogleDoc (Google Drive picker).
 *
 * Loaded by the New UI (not by Classic) from this module's newui/manifest.json. The file runs once per process
 * dialog with the process script context in scope (OB, callAction, ...). The function keeps the name the Application
 * Dictionary references as the Handler of this manual process, and the New UI calls it as Classic does:
 * handler(params, standardWindow), with this = params.
 *
 * Differences with Classic:
 * - The access token comes from the kernel action GetOAuthTokenActionHandler of com.etendoerp.metadata (same
 *   answer as the GetOAuthToken servlet Classic fetches): the New UI reaches Classic through the kernel actions,
 *   not through plain servlets.
 * - Classic calls OB.ETRX.openGooglePickerPopup() as a method of OB.ETRX, so `this` is OB.ETRX instead of the
 *   process parameters: its window messages never show, and the success path throws a TypeError. Here the function
 *   runs with this = params, so the errors and the "file approved" message reach the window, as the code intends.
 * - The New UI keeps the process dialog open while the handler works: the handler returns a promise that settles
 *   when the picker answers or its window is closed, so the messages still reach the window.
 *
 * Classic counterparts: ../js/approveGoogleDoc-picker.js, ../js/google-picker.js
 */
OB.ETRX = OB.ETRX || {};
OB.ETRX.GooglePicker = OB.ETRX.GooglePicker || {};

/** How often the handler checks whether the picker window was closed (ms). */
OB.ETRX.GooglePicker.CLOSED_POLL_MS = 1000;

/** Writes the loading page into the picker window (the Classic page). */
OB.ETRX.GooglePicker.renderLoading = function (win, text = 'Loading…') {
  if (!win || win.closed) return;
  win.document.open();
  win.document.write(`
    <meta charset="utf-8" />
    <title>${text}</title>
    <style>
      html,body { height:100%; margin:0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Arial, sans-serif; background:#0b0f19; color:#e6eaf2; }
      .wrap { height:100%; display:grid; place-items:center; }
      .card { text-align:center; padding:24px 28px; border:1px solid #1f2a3a; border-radius:14px; background:#0f1523; box-shadow:0 10px 30px rgba(0,0,0,.35); min-width:280px }
      .sp { width:34px; height:34px; border:3px solid #1f2a3a; border-top-color:#6ea8fe; border-radius:50%; margin:0 auto 12px; animation:rot 1s linear infinite }
      .t1 { font-size:15px; font-weight:600; margin:0 }
      .t2 { font-size:13px; opacity:.7; margin:6px 0 0 }
      @keyframes rot { to { transform: rotate(360deg) } }
    </style>
    <div class="wrap">
      <div class="card">
        <div class="sp"></div>
        <p class="t1">${text}</p>
        <p class="t2">${OB.I18N.getLabel('OBUIAPP_PROCESSING')}</p>
      </div>
    </div>
  `);
  win.document.close();
};

/** Writes the error page into the picker window (the Classic page). */
OB.ETRX.GooglePicker.renderError = function (win, title, message) {
  if (!win || win.closed) return;
  win.document.open();
  win.document.write(`
    <meta charset="utf-8" />
    <title>${title || 'Error'}</title>
    <style>
      html,body { height:100%; margin:0; font-family: system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Arial, sans-serif; background:#0b0f19; color:#e6eaf2; }
      .wrap { height:100%; display:grid; place-items:center; }
      .card { text-align:center; padding:22px 24px; border:1px solid #1f2a3a; border-radius:14px; background:#0f1523; box-shadow:0 10px 30px rgba(0,0,0,.35); min-width:320px; max-width:520px }
      .ico { font-size:28px; margin-bottom:8px }
      .t1 { font-size:16px; font-weight:700; margin:0 0 4px }
      .t2 { font-size:13px; opacity:.78; margin:0 0 14px; white-space:pre-wrap }
      .row { display:flex; gap:8px; justify-content:center }
      button { appearance:none; border:1px solid #2a3850; background:#131a2b; color:#e6eaf2; border-radius:10px; padding:9px 12px; font-size:13px; cursor:pointer }
    </style>
    <div class="wrap" role="alert" aria-live="assertive">
      <div class="card">
        <div class="ico">⚠️</div>
        <p class="t1">${title || (OB.I18N.getLabel('ETRX_GooglePickerError') || 'Error')}</p>
        <p class="t2">${message || (OB.I18N.getLabel('ETRX_TokenError') || '')}</p>
        <div class="row">
          <button onclick="window.close()">${OB.I18N.getLabel('OBUIAPP_Close') || 'Cerrar'}</button>
        </div>
      </div>
    </div>
  `);
  win.document.close();
};

/** The middleware URL of the SSO properties (GetSSOProperties), as Classic. */
OB.ETRX.GooglePicker.getMiddlewareURL = function () {
  return new Promise(function (resolve, reject) {
    OB.RemoteCallManager.call(
      'com.etendoerp.etendorx.GetSSOProperties',
      { properties: 'middleware.url' },
      {},
      function (response, data) {
        if (data && data.message && data.message.severity === 'error') {
          reject(new Error(data.message.text));
          return;
        }
        const middlewareURL = data && (data.middlewareurl || data.middlewareUrl);
        if (!middlewareURL) {
          reject(new Error(OB.I18N.getLabel('ETRX_ErrorRetrievingMiddlewareURL')));
          return;
        }
        resolve(middlewareURL);
      }
    );
  });
};

/**
 * Opens the Google Drive picker of the middleware and reports its answer in the window. Runs with this = the
 * manual-process params (this.processOwnerView: the launching tab).
 *
 * @param {string} [processEndpointName] endpoint that processes the picked document (Classic passes none)
 * @param {string} [ssoBaseFromArg] middleware URL, instead of the SSO properties
 * @returns {Promise} settles when the picker answers, fails, or its window is closed
 */
OB.ETRX.openGooglePickerPopup = async function (processEndpointName, ssoBaseFromArg) {
  const owner = this && this.processOwnerView;
  const showMessage = function (type, title, text) {
    if (owner && owner.messageBar) {
      owner.messageBar.setMessage(type, title, text);
    }
  };
  const screenWidth = window.screen.width;
  const screenHeight = window.screen.height;
  const popupWidth = screenWidth * 0.5;
  const popupHeight = screenHeight * 0.5;
  const left = (screenWidth - popupWidth) / 2;
  const upperMargin = (screenHeight - popupHeight) / 2;
  const sizeProperties = `width=${popupWidth},height=${popupHeight},left=${left},top=${upperMargin}`;

  const popup = window.open('about:blank', 'GooglePicker', sizeProperties);
  if (!popup) {
    showMessage('error', OB.I18N.getLabel('ETRX_GooglePickerError'), OB.I18N.getLabel('ETRX_PopUpBlocked'));
    return;
  }
  OB.ETRX.GooglePicker.renderLoading(popup, OB.I18N.getLabel('ETRX_StartingSSO'));

  try {
    // New UI: the token comes from the kernel action, with the answer of the GetOAuthToken servlet.
    const tokenResponse = await callAction('com.etendoerp.metadata.GetOAuthTokenActionHandler', {});
    const tokenData = (tokenResponse && tokenResponse.data) || {};
    const sessionToken = tokenData.accessToken;
    if (tokenData.error) {
      // Classic: the servlet answered an error status.
      const errText = tokenData.error + OB.I18N.getLabel('ETRX_RefreshTokenManually');
      OB.ETRX.GooglePicker.renderError(popup, OB.I18N.getLabel('ETRX_TokenError'), errText);
      showMessage('error', OB.I18N.getLabel('ETRX_TokenError'), errText);
      return;
    }
    if (!sessionToken) {
      const msg = OB.I18N.getLabel('ETRX_TokenError');
      OB.ETRX.GooglePicker.renderError(popup, OB.I18N.getLabel('ETRX_TokenError'), msg);
      showMessage('error', OB.I18N.getLabel('ETRX_TokenError'), msg);
      return;
    }

    const ssoBase = ssoBaseFromArg || (await OB.ETRX.GooglePicker.getMiddlewareURL());
    const returnOrigin = window.location.origin;
    const titleText = encodeURIComponent(OB.I18N.getLabel('ETRX_SelectGDriveFile'));
    const buttonText = encodeURIComponent(OB.I18N.getLabel('ETRX_SelectGDriveFile'));
    const successMessage = encodeURIComponent(OB.I18N.getLabel('ETRX_SuccessFileApprove'));
    let url =
      `${ssoBase}/picker?session=${encodeURIComponent(sessionToken)}&returnOrigin=${encodeURIComponent(returnOrigin)}` +
      `&titleText=${titleText}&buttonText=${buttonText}&successMessage=${successMessage}`;
    if (processEndpointName) {
      url += `&processEndpoint=${encodeURIComponent(processEndpointName)}`;
    }
    const ssoOrigin = new URL(ssoBase, window.location.href).origin;

    await new Promise(function (resolve) {
      let closedCheck = null;
      const listener = function (evt) {
        if (evt.origin !== ssoOrigin) {
          return;
        }
        const data = evt.data || {};
        if (data.type !== 'PICKER_SUCCESS') {
          return;
        }
        finish();
        const payload = data.payload || {};
        if (!payload.processEndpoint) {
          showMessage('success', OB.I18N.getLabel('ETRX_SuccessFileApprove'), '');
          resolve();
          return;
        }
        fetch(payload.processEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload.doc)
        })
          .then(function (r) {
            return r.json();
          })
          .then(function (result) {
            if (result.status === 'ok') {
              showMessage('success', OB.I18N.getLabel('ETRX_SuccessFileApprove'), '');
            } else {
              showMessage('error', OB.I18N.getLabel('ETRX_GooglePickerError'), result.message);
            }
          })
          .catch(function (err) {
            showMessage('error', OB.I18N.getLabel('ETRX_GooglePickerError'), err.message);
          })
          .then(resolve);
      };
      const finish = function () {
        window.removeEventListener('message', listener);
        clearInterval(closedCheck);
      };
      window.addEventListener('message', listener);
      // New UI: the dialog waits for the picker; closing its window without picking ends the wait.
      closedCheck = setInterval(function () {
        if (popup.closed) {
          finish();
          resolve();
        }
      }, OB.ETRX.GooglePicker.CLOSED_POLL_MS);
      popup.location.replace(url);
    });
  } catch (error) {
    OB.ETRX.GooglePicker.renderError(popup, OB.I18N.getLabel('ETRX_GooglePickerError'), (error && error.message) || '');
    showMessage('error', OB.I18N.getLabel('ETRX_GooglePickerError'), (error && error.message) || '');
    console.error(error);
  }
};

/**
 * Handler of the ApproveGoogleDoc manual process (as Classic OB.ETRX.approveGoogleDoc), with the picker running on
 * the process parameters (see the differences above).
 *
 * @param {Object} params the Classic manual-process parameters
 * @returns {Promise} settles when the picker answers or its window is closed
 */
OB.ETRX.approveGoogleDoc = function (params) {
  return OB.ETRX.openGooglePickerPopup.call(params);
};
