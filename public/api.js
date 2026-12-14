/* Small wrapper around fetch() for talking to the PlaceTrack API. */
(function () {
  'use strict';

  var TOKEN_KEY = 'placetrack:token';

  function ApiError(status, code, message, details) {
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.message = message;
    this.details = details;
  }
  ApiError.prototype = Object.create(Error.prototype);

  function qs(params) {
    var q = new URLSearchParams();
    Object.keys(params).forEach(function (k) {
      var v = params[k];
      if (v !== '' && v !== null && v !== undefined && v !== false) q.set(k, String(v));
    });
    var s = q.toString();
    return s ? '?' + s : '';
  }

  var api = {
    qs: qs,
    onUnauthorized: null,
    getToken: function () { try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; } },
    setToken: function (t) { try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { /* ignore */ } },
    clearToken: function () { try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ } },

    request: function (method, path, body) {
      var headers = {};
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      var token = api.getToken();
      if (token) headers.Authorization = 'Bearer ' + token;

      return fetch(path, { method: method, headers: headers, body: body !== undefined ? JSON.stringify(body) : undefined })
        .catch(function () { throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Is it running?'); })
        .then(function (res) {
          return res.json().catch(function () { return null; }).then(function (data) {
            if (res.ok) return data;
            var err = (data && data.error) || { code: 'ERROR', message: 'Request failed (' + res.status + ')' };
            if (res.status === 401 && token && api.onUnauthorized) api.onUnauthorized();
            throw new ApiError(res.status, err.code, err.message, err.details);
          });
        });
    },
    get: function (p) { return api.request('GET', p); },
    post: function (p, b) { return api.request('POST', p, b === undefined ? {} : b); },
    put: function (p, b) { return api.request('PUT', p, b); },
    patch: function (p, b) { return api.request('PATCH', p, b); }
  };

  window.api = api;
  window.ApiError = ApiError;
})();
