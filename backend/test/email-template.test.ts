/** Rendering rules for staff-edited emails. No database. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMAIL_TEMPLATES, sampleVariables } from '../src/modules/email-template/email-template.definitions';
import { placeholderProblem, renderTemplate, sanitizeBody } from '../src/modules/email-template/email-template.render';

const definition = EMAIL_TEMPLATES[0]!;
const values = sampleVariables(definition);
const content = (over = {}) => ({ ...definition.defaults, ...over });

test('every built-in template renders with its sample values and leaves no placeholder behind', () => {
  for (const d of EMAIL_TEMPLATES) {
    const mail = renderTemplate(d, d.defaults, sampleVariables(d));
    assert.doesNotMatch(mail.subject + mail.html, /\{\{|\}\}/);
    assert.equal(sanitizeBody(d.defaults.bodyHtml), d.defaults.bodyHtml);
  }
  const { subject, html } = renderTemplate(definition, definition.defaults, values);
  assert.equal(subject, 'New booking awaiting approval: BA-1450 from Himal Travels Pvt. Ltd.');
  assert.match(html, /href="https:\/\/admin\.example\.com\/b2b\/bookings\/sample"/);
  assert.match(html, /<td style="[^"]*border:1px solid #f0e2c8[^"]*"><p style="margin:0/);
});

test('values are escaped, keep their line breaks, and cannot add email headers', () => {
  const evil = { ...values, agencyName: '<script>x</script>&\r\nBcc: a@b.c', agencyMessage: 'one\n<img src=x onerror=1>' };
  const { subject, html } = renderTemplate(definition, definition.defaults, evil);
  assert.doesNotMatch(subject, /[\r\n]/);
  assert.doesNotMatch(html, /<script|<img src="?x/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /one<br \/>&lt;img/);
});

test('staff HTML cannot carry scripts, handlers, unsafe links or loaded styles', () => {
  const body =
    '<p onclick="a()" style="color:red;background-image:url(http://x);position:fixed">hi</p><script>1</script><iframe src="//x"></iframe>' +
    '<a href="javascript:alert(1)">bad</a><a href="{{agencyMessage}}">value</a><img src="data:image/png;base64,AA">';
  const { html } = renderTemplate(definition, content({ bodyHtml: sanitizeBody(body) }), { ...values, agencyMessage: 'javascript:alert(2)' });
  assert.doesNotMatch(html, /onclick|<script|<iframe|javascript:|url\(|position:|data:/);
  assert.match(html, /<p style="margin:0 0 14px;color:red">hi<\/p>/);
});

test('unknown and broken placeholders are refused', () => {
  assert.match(placeholderProblem('Hi {{passportNo}}', definition) ?? '', /Unknown placeholder \{\{passportNo\}\}/);
  for (const broken of ['{{agencyName', '{{agency<b>Name</b>}}', '{{ }}', 'agencyName}}']) assert.match(placeholderProblem(broken, definition) ?? '', /broken/);
  assert.equal(placeholderProblem('{{ agencyName }} {{bookingRef}}', definition), null);
  assert.throws(() => renderTemplate(definition, content({ subject: '{{nope}}' }), values));
});

test('the button is left out when there is no link', () => {
  assert.doesNotMatch(renderTemplate(definition, definition.defaults, { ...values, reviewUrl: '' }).html, /Review booking/);
});
