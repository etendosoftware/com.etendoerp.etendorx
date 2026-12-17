/*
 * New UI adaptation of the client logic of: GetMiddlewareToken (provider and scope chooser).
 *
 * Loaded by the New UI (not by Classic) from this module's newui/manifest.json. The file runs once per process
 * dialog with the process script context in scope (OB, openComponent, callAction, ...).
 *
 * Classic builds a DOM dialog (../js/oAuthToken/ETRX_GetMiddlewareToken.js): a card per provider with one icon
 * button per scope, and opens the authentication popup of the chosen scope. The New UI does the same with a module
 * component: the manual handler OB.ETRX.middlewareToken.getMiddlewareToken asks the server for the providers
 * (SSOProviderListActionHandler, which also answers the account id) and opens the component
 * "ETRX_MiddlewareToken" (registered below), written with the kit the New UI hands to module components. The
 * classes it uses that the New UI does not compile come in ETRX_MiddlewareToken.css, generated with
 * client/scripts/ui-extensions/module-css.mjs.
 *
 * Difference with Classic: Classic opens a blank popup during the click and navigates it once the account id
 * arrives; here the account id arrives with the providers, so the click opens the popup at its final URL.
 *
 * Classic counterpart: ../js/oAuthToken/ETRX_GetMiddlewareToken.js
 */
OB.ETRX = OB.ETRX || {};
OB.ETRX.MiddlewareToken = OB.ETRX.MiddlewareToken || {};

/** The GetMiddlewareToken process. */
OB.ETRX.MiddlewareToken.PROCESS_ID = '3B85498FECA646F19AD0E5D416C36776';
OB.ETRX.MiddlewareToken.POPUP_WINDOW_NAME = 'Authentication Popup';
OB.ETRX.MiddlewareToken.POPUP_SCREEN_RATIO = 0.5;

/** Texts of the component (as they were in the New UI). */
OB.ETRX.MiddlewareToken.LABELS = {
  en: {
    title: 'Select a provider',
    selectScope: 'Select the scope',
    cancel: 'Cancel',
    close: 'Close',
    errorTitle: 'Providers could not be loaded',
    noProviders: 'The middleware did not return any provider.',
    popupBlocked: 'Your browser blocked the window this process tried to open.',
    openLink: 'Open link',
    errors: {
      noRecordSelected: 'Select an OAuth Provider record before running this process.',
      noProviderId: 'No OAuth Provider record was supplied.',
      providerNotFound: 'The OAuth Provider record was not found.',
      noEndpoint: 'The OAuth Provider record has no Authorization Endpoint configured.',
      unreadableResponse: 'The middleware returned an unreadable provider list.',
      unreachable: 'The middleware could not be reached. Contact the system administrator.'
    }
  },
  es: {
    title: 'Selecciona un proveedor',
    selectScope: 'Selecciona el alcance',
    cancel: 'Cancelar',
    close: 'Cerrar',
    errorTitle: 'No se pudieron cargar los proveedores',
    noProviders: 'El middleware no devolvió ningún proveedor.',
    popupBlocked: 'El navegador bloqueó la ventana que este proceso intentó abrir.',
    openLink: 'Abrir enlace',
    errors: {
      noRecordSelected: 'Selecciona un registro de Proveedor oAuth antes de ejecutar este proceso.',
      noProviderId: 'No se indicó ningún registro de Proveedor oAuth.',
      providerNotFound: 'No se encontró el registro de Proveedor oAuth.',
      noEndpoint: 'El registro de Proveedor oAuth no tiene configurado el Authorization Endpoint.',
      unreadableResponse: 'El middleware devolvió una lista de proveedores ilegible.',
      unreachable: 'No se pudo contactar al middleware. Contacta al administrador del sistema.'
    }
  }
};

/** The error codes the handler answers; any other one is shown as "unreachable". */
OB.ETRX.MiddlewareToken.ERROR_CODES = [
  'noRecordSelected',
  'noProviderId',
  'providerNotFound',
  'noEndpoint',
  'unreadableResponse',
  'unreachable'
];

/** The scope icon of a scope URL (kit icon names). */
OB.ETRX.MiddlewareToken.scopeIcon = function (scope) {
  const needle = String(scope || '').toLowerCase();
  const icons = [
    ['drive', 'hardDrive'],
    ['calendar', 'calendar'],
    ['gmail', 'mail'],
    ['mail', 'mail']
  ];
  for (const [word, icon] of icons) {
    if (needle.includes(word)) {
      return icon;
    }
  }
  return 'key';
};

/** One choice per scope of every provider, in the order the middleware answered. */
OB.ETRX.MiddlewareToken.flattenScopeChoices = function (providers) {
  const choices = [];
  Object.keys(providers || {}).forEach(function (providerId) {
    const provider = providers[providerId] || {};
    const name = provider.name || providerId;
    (provider.scopes || []).forEach(function (scopeData) {
      const scope = scopeData && typeof scopeData.scope === 'string' ? scopeData.scope : '';
      if (!scope) {
        return;
      }
      choices.push({
        providerId: providerId,
        providerLabel: name.charAt(0).toUpperCase() + name.slice(1),
        scope: scope,
        // Classic assigns label = scopeName; the scope URL keeps a nameless entry identifiable.
        label: scopeData.name || scope,
        description: scopeData.description || ''
      });
    });
  });
  return choices;
};

/** The choices grouped by provider, in first-seen order. */
OB.ETRX.MiddlewareToken.groupChoicesByProvider = function (choices) {
  const groups = [];
  const byId = {};
  choices.forEach(function (choice) {
    if (!byId[choice.providerId]) {
      byId[choice.providerId] = { label: choice.providerLabel, choices: [] };
      groups.push(byId[choice.providerId]);
    }
    byId[choice.providerId].choices.push(choice);
  });
  return groups;
};

/** The `state` of the authentication request: a random value and the user. */
OB.ETRX.MiddlewareToken.buildAuthState = function (userId) {
  let random;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    random = crypto.randomUUID();
  } else {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    random = Array.from(bytes, function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }
  return btoa(JSON.stringify({ state: random, userId: userId }));
};

/** The popup features: half the screen, centred. */
OB.ETRX.MiddlewareToken.buildPopupFeatures = function (screenSize) {
  const ratio = OB.ETRX.MiddlewareToken.POPUP_SCREEN_RATIO;
  const width = Math.round(screenSize.width * ratio);
  const height = Math.round(screenSize.height * ratio);
  return (
    'width=' + width + ',height=' + height +
    ',left=' + Math.round((screenSize.width - width) / 2) +
    ',top=' + Math.round((screenSize.height - height) / 2)
  );
};

/** The authentication URL of a scope. */
OB.ETRX.MiddlewareToken.buildAuthUrl = function (p) {
  const query = new URLSearchParams({
    provider: p.providerId.toLowerCase(),
    account_id: p.accountId,
    scope: p.scope,
    redirect_uri: p.redirectUri,
    state: p.state
  });
  return p.startEndpoint + '?' + query.toString();
};

/**
 * The provider and scope chooser.
 *
 * @param {Object} props providers, accountId, redirectUri, startEndpoint, errorCode, onClose, kit
 */
OB.ETRX.MiddlewareToken.Component = function (props) {
  const kit = props.kit;
  const html = kit.html;
  const React = kit.React;
  const icons = kit.ui.icons;
  const M = OB.ETRX.MiddlewareToken;
  const t = React.useMemo(function () {
    return kit.labels(M.LABELS);
  }, [kit]);
  const blockedState = React.useState(null);
  const blockedUrl = blockedState[0];
  const setBlockedUrl = blockedState[1];
  const groups = React.useMemo(function () {
    return M.groupChoicesByProvider(M.flattenScopeChoices(props.providers));
  }, [props.providers]);

  const handleScopeClick = function (choice) {
    const url = M.buildAuthUrl({
      startEndpoint: props.startEndpoint,
      providerId: choice.providerId,
      accountId: props.accountId,
      scope: choice.scope,
      redirectUri: props.redirectUri,
      state: M.buildAuthState(kit.user.id)
    });
    // Opened synchronously inside the click, so no popup blocker intercepts it.
    const popup = window.open(url, M.POPUP_WINDOW_NAME, M.buildPopupFeatures(window.screen));
    if (!popup) {
      console.warn('[ETRX_MiddlewareToken] the authentication popup was blocked');
      setBlockedUrl(url);
      return;
    }
    props.onClose();
  };

  const renderBody = function () {
    if (props.errorCode) {
      const code = M.ERROR_CODES.includes(props.errorCode) ? props.errorCode : 'unreachable';
      return html`<div className="p-3 rounded border-l-4 bg-gray-50 border-red-500">
        <h4 className="font-bold text-sm text-red-600">${t('errorTitle')}</h4>
        <p className="text-sm text-gray-700 whitespace-pre-line mt-1">${t('errors.' + code)}</p>
      </div>`;
    }
    if (groups.length === 0) {
      return html`<p className="text-sm text-gray-600">${t('noProviders')}</p>`;
    }
    return groups.map(function (group) {
      return html`<div key=${group.label} className="rounded-lg border border-(--color-baseline-20) bg-white p-4 shadow-sm">
        <h4 className="m-0 text-base font-bold text-(--color-baseline-90)">${group.label}</h4>
        <p className="mt-1 mb-3 text-xs text-(--color-baseline-60)">${t('selectScope')}</p>
        <hr className="border-0 border-t border-(--color-baseline-20)" />
        <div className="mt-3 flex flex-wrap gap-4">
          ${group.choices.map(function (choice) {
            const ScopeIcon = icons[M.scopeIcon(choice.scope)];
            return html`<div key=${choice.scope} className="flex w-20 flex-col items-center">
              <button
                type="button"
                title=${choice.description}
                aria-label=${choice.label}
                onClick=${function () {
                  handleScopeClick(choice);
                }}
                className="flex h-12 w-12 items-center justify-center rounded-lg bg-(--color-baseline-90) transition-colors hover:bg-(--color-baseline-80) focus:outline-none focus:ring-2 focus:ring-(--color-etendo-main)">
                <${ScopeIcon} className="h-6 w-6 fill-white" />
              </button>
              <span className="mt-1 text-center text-xs text-(--color-baseline-60)">${choice.label}</span>
            </div>`;
          })}
        </div>
      </div>`;
    });
  };

  return html`<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div className="relative flex max-h-[80vh] w-full max-w-xl flex-col overflow-hidden rounded-lg bg-white shadow-lg">
      <div className="flex items-center justify-between border-b border-(--color-baseline-20) p-4">
        <h3 className="text-lg font-bold">${t('title')}</h3>
        <button
          type="button"
          onClick=${function () {
            props.onClose();
          }}
          title=${t('close')}
          aria-label=${t('close')}
          className="rounded-full p-1 hover:bg-(--color-baseline-10)">
          <${icons.close} className="h-5 w-5" />
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-auto p-4">
        ${renderBody()}
        ${blockedUrl &&
        html`<div className="rounded border-l-4 border-amber-500 bg-gray-50 p-3">
          <p className="text-sm text-gray-700">${t('popupBlocked')}</p>
          <a
            href=${blockedUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick=${function () {
              props.onClose();
            }}
            className="mt-1 inline-block text-sm font-bold text-(--color-etendo-main) underline">
            ${t('openLink')}
          </a>
        </div>`}
      </div>

      <div className="flex justify-end border-t border-(--color-baseline-20) p-4">
        <button
          type="button"
          onClick=${function () {
            props.onClose();
          }}
          className="rounded bg-(--color-baseline-10) px-4 py-2 text-sm hover:bg-(--color-baseline-20)">
          ${t('cancel')}
        </button>
      </div>
    </div>
  </div>`;
};

OB.NewUI.components.register('ETRX_MiddlewareToken', OB.ETRX.MiddlewareToken.Component);

/**
 * Handler of the GetMiddlewareToken manual process (as Classic OB.ETRX.middlewareToken.getMiddlewareToken): asks
 * the server for the providers of the selected OAuth provider and opens the chooser. A failure is shown inside the
 * chooser, with the reason the server gave.
 *
 * @param {Object} params the Classic manual-process parameters (params.button.contextView: the launching tab)
 * @returns {Promise} settles when the chooser closes
 */
OB.ETRX.middlewareToken = OB.ETRX.middlewareToken || {};
OB.ETRX.middlewareToken.getMiddlewareToken = async function (params) {
  const record = params.button.contextView.viewGrid.getSelectedRecords()[0];
  const props = { providers: {}, accountId: '', redirectUri: '', startEndpoint: '' };
  if (!record) {
    props.errorCode = 'noRecordSelected';
  } else {
    let body;
    try {
      const response = await callAction(
        'com.etendoerp.metadata.SSOProviderListActionHandler',
        { _buttonValue: 'DONE', _params: { etrxOauthProviderId: record.id } },
        { queryParams: { processId: OB.ETRX.MiddlewareToken.PROCESS_ID } }
      );
      body = (response && response.data) || {};
    } catch (e) {
      body = { errorCode: 'unreachable' };
    }
    if (body.status !== 'Success') {
      props.errorCode = body.errorCode || 'unreachable';
    } else {
      props.providers = body.providers || {};
      props.accountId = body.accountId || '';
      props.redirectUri = body.redirectUri || '';
      props.startEndpoint = body.startEndpoint || '';
    }
  }
  await openComponent('ETRX_MiddlewareToken', props);
};
