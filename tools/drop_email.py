# builds the "art drop is live" broadcast email (for Resend). Images: img/email/. Usage: python3 tools/drop_email.py https://www.kristinestefanija.com/img/email out.html
import sys
BASE = sys.argv[1]
out = sys.argv[2]
html = f"""<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>My first art drop is hereeee</title></head>
<body style="margin:0; padding:0; background:#ffffff;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;">
    <tr><td align="center" style="padding:20px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; background:#7a2d8c; border-radius:28px;">
        <tr><td align="center" style="padding:44px 24px 10px;">
          <img src="{BASE}/drop-signature.png" width="230" alt="Kristine Stefanija" style="display:block; width:230px; max-width:70%; height:auto; border:0;">
        </td></tr>
        <tr><td align="center" style="padding:26px 24px 8px; font-family:'Courier New', Courier, monospace; font-weight:700; font-size:15px; letter-spacing:4px; color:#ffc2e0;">
          HELLO FRIEND,
        </td></tr>
        <tr><td align="center" style="padding:4px 18px 0;">
          <img src="{BASE}/drop-headline.png" width="440" alt="My first art drop is hereeee" style="display:block; width:440px; max-width:100%; height:auto; border:0; font-family:Arial, sans-serif; font-size:32px; font-weight:700; color:#c8ec1a;">
        </td></tr>
        <tr><td align="center" style="padding:26px 24px 10px;">
          <a href="https://www.kristinestefanija.com" style="text-decoration:none;"><img src="{BASE}/drop-sun.gif" width="300" alt="Kristine's face in a spinning green sun" style="display:block; width:300px; max-width:80%; height:auto; border:0;"></a>
        </td></tr>
        <tr><td align="center" style="padding:24px 24px 44px;">
          <a href="https://www.kristinestefanija.com" style="display:inline-block; background:#c8ec1a; color:#141a45; border:3px solid #141a45; border-radius:99px; box-shadow:4px 4px 0 #141a45; padding:13px 30px; font-family:'Courier New', Courier, monospace; font-weight:700; font-size:15px; letter-spacing:3px; text-decoration:none;">ENTER THE DROP</a>
        </td></tr>
        <tr><td align="center" style="padding:0 24px 40px; font-family:'Courier New', Courier, monospace; font-size:12px; letter-spacing:1px; line-height:1.9; color:#ffffff;">
          <a href="https://www.instagram.com/kristinestefanija/" style="color:#ffffff; font-weight:700;">@KRISTINESTEFANIJA</a> &middot; <a href="https://www.kristinestefanija.com" style="color:#ffffff; font-weight:700;">KRISTINESTEFANIJA.COM</a><br>
          <a href="{{{{{{RESEND_UNSUBSCRIBE_URL}}}}}}" style="color:#ffffff;">Unsubscribe</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>
"""
open(out, 'w').write(html)
