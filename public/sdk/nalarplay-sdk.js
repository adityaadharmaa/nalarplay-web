(function (global) {
  'use strict';

  var SDK_VERSION = '1.0.0';
  var pendingRequests = {};
  var reqCounter = 0;
  var cachedState = null;

  var isEmbedded = (function () {
    try {
      return window.self !== window.top;
    } catch (e) {
      return true;
    }
  })();

  function sendBridgeRequest(action, payload) {
    if (!isEmbedded) {
      return handleLocalSandbox(action, payload);
    }

    return new Promise(function (resolve, reject) {
      var requestId = 'np_' + Date.now() + '_' + (++reqCounter);
      var timer = setTimeout(function () {
        delete pendingRequests[requestId];
        reject(new Error('NalarPlay SDK timeout saat memanggil: ' + action));
      }, 10000);

      pendingRequests[requestId] = {
        resolve: function (data) {
          clearTimeout(timer);
          resolve(data);
        },
        reject: function (err) {
          clearTimeout(timer);
          reject(err);
        },
      };

      window.parent.postMessage(
        {
          source: 'NALARPLAY_GAME_SDK',
          version: SDK_VERSION,
          requestId: requestId,
          action: action,
          payload: payload || {},
        },
        '*'
      );
    });
  }

  function handleLocalSandbox(action, payload) {
    var storageKey = 'nalarplay_sdk_local_sandbox';
    var state = {
      userId: 'local-dev-sandbox',
      username: 'Developer Sandbox',
      isVip: true,
      coins: 5000,
      diamonds: 100,
      saveData: null,
      highScore: 0,
    };

    try {
      var raw = localStorage.getItem(storageKey);
      if (raw) {
        var parsed = JSON.parse(raw);
        state = Object.assign(state, parsed);
      }
    } catch (e) {}

    if (action === 'INIT') {
      cachedState = state;
      return Promise.resolve(state);
    }
    if (action === 'SAVE_PROGRESS') {
      state.saveData = payload.saveData || null;
      state.highScore = Math.max(Number(state.highScore || 0), Number(payload.highScore || 0));
      try {
        localStorage.setItem(storageKey, JSON.stringify(state));
      } catch (e) {}
      return Promise.resolve({ success: true, saveData: state.saveData });
    }
    if (action === 'ADD_COINS') {
      var addAmt = Math.max(0, Math.floor(Number(payload.amount || 0)));
      state.coins += addAmt;
      try {
        localStorage.setItem(storageKey, JSON.stringify(state));
      } catch (e) {}
      return Promise.resolve({ success: true, coins: state.coins });
    }
    if (action === 'SPEND_COINS') {
      var spendAmt = Math.max(0, Math.floor(Number(payload.amount || 0)));
      if (state.coins < spendAmt) {
        return Promise.reject(new Error('Saldo Koin Sandbox tidak mencukupi.'));
      }
      state.coins -= spendAmt;
      try {
        localStorage.setItem(storageKey, JSON.stringify(state));
      } catch (e) {}
      return Promise.resolve({ success: true, coins: state.coins });
    }
    return Promise.resolve({ success: true });
  }

  window.addEventListener('message', function (event) {
    var msg = event.data;
    if (!msg || msg.source !== 'NALARPLAY_PORTAL_HOST' || !msg.requestId) return;
    var pending = pendingRequests[msg.requestId];
    if (!pending) return;
    delete pendingRequests[msg.requestId];

    if (msg.error) {
      pending.reject(new Error(msg.error));
    } else {
      if (msg.action === 'INIT' && msg.data) {
        cachedState = msg.data;
      }
      pending.resolve(msg.data);
    }
  });

  global.NalarPlay = {
    version: SDK_VERSION,
    isEmbedded: isEmbedded,
    init: function () {
      return sendBridgeRequest('INIT', {});
    },
    getCachedPlayer: function () {
      return cachedState;
    },
    saveProgress: function (saveData, highScore) {
      return sendBridgeRequest('SAVE_PROGRESS', {
        saveData: saveData || {},
        highScore: Number(highScore || 0),
      });
    },
    addCoins: function (amount, reason) {
      return sendBridgeRequest('ADD_COINS', {
        amount: Math.floor(Number(amount || 0)),
        reason: String(reason || 'Hadiah Gameplay'),
      });
    },
    spendCoins: function (amount, reason) {
      return sendBridgeRequest('SPEND_COINS', {
        amount: Math.floor(Number(amount || 0)),
        reason: String(reason || 'Pembelian Item Game'),
      });
    },
    notify: function (title, body) {
      return sendBridgeRequest('NOTIFY', {
        title: String(title || 'Info Game'),
        body: String(body || ''),
      });
    },
    exit: function () {
      return sendBridgeRequest('EXIT_GAME', {});
    },
  };
})(typeof window !== 'undefined' ? window : this);
