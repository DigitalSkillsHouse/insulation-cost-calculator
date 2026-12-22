/**
 * Google Consent Mode defaults. Must load before gtag.js.
 * Saved choice wins. With no choice yet, storage is denied in the EEA, UK and
 * Switzerland and granted elsewhere. The banner in layout.js updates the choice.
 */
window.dataLayer = window.dataLayer || [];
(function () {
  function gtag() { window.dataLayer.push(arguments); }
  function settings(value) {
    return { ad_storage: value, ad_user_data: value, ad_personalization: value, analytics_storage: value };
  }
  window.icaUpdateConsent = function (choice) {
    gtag('consent', 'update', settings(choice === 'accepted' ? 'granted' : 'denied'));
  };

  var choice = null;
  try { choice = localStorage.getItem('ica_cookie_consent'); } catch (e) {}

  if (choice === 'accepted' || choice === 'declined') {
    gtag('consent', 'default', settings(choice === 'accepted' ? 'granted' : 'denied'));
    return;
  }
  var regional = settings('denied');
  regional.region = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV',
    'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH'];
  gtag('consent', 'default', regional);
  gtag('consent', 'default', settings('granted'));
}());
