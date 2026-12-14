/**
 * Dreamjar: emails you when someone signs up.
 * Paste into script.google.com (signed in as the Gmail that should receive the emails),
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * Supabase calls the web app URL from a trigger on new users (see 0006_notify_signup.sql).
 */
const KEY = 'CHANGE_ME_RANDOM_KEY';            // must match the ?key= in the SQL
const TO = Session.getEffectiveUser().getEmail();

function doPost(e) {
  if (!e || !e.parameter || e.parameter.key !== KEY) return ContentService.createTextOutput('forbidden');
  const u = JSON.parse(e.postData.contents || '{}');
  const props = PropertiesService.getScriptProperties();
  const total = Number(props.getProperty('total') || 0) + 1;
  props.setProperty('total', String(total));

  const when = Utilities.formatDate(new Date(u.created_at || Date.now()), 'Asia/Kolkata', 'd MMM yyyy, h:mm a');
  MailApp.sendEmail({
    to: TO,
    subject: 'New Dreamjar user: ' + (u.name || u.email || 'someone'),
    htmlBody:
      '<p>Someone just joined <b>Dreamjar</b> 🌙</p>' +
      '<p><b>Name:</b> ' + escapeHtml(u.name || '-') + '<br>' +
      '<b>Email:</b> ' + escapeHtml(u.email || '-') + '<br>' +
      '<b>Signed up:</b> ' + when + ' (IST)<br>' +
      '<b>Total sign-ups so far:</b> ' + total + '</p>' +
      '<p><a href="https://supabase.com/dashboard/project/syncwqmcqfzkdhtiqjrx/auth/users">See all users in Supabase</a></p>',
  });
  return ContentService.createTextOutput('ok');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
