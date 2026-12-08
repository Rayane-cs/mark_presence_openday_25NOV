from collections.abc import Mapping
from email.message import EmailMessage
import html
import smtplib
import ssl

GMAIL_SMTP_HOST = "smtp.gmail.com"
GMAIL_SMTP_PORT = 465
SMTP_TIMEOUT_SECONDS = 10


def build_otp_message(email: str, code: str, lang: str, config: Mapping) -> EmailMessage:
    gmail_user = str(config.get("GMAIL_USER") or "").replace("\r", " ").replace("\n", " ").strip()
    mail_from = str(config.get("MAIL_FROM") or gmail_user).replace("\r", " ").replace("\n", " ").strip()
    if not gmail_user or not config.get("GMAIL_APP_PASSWORD") or not mail_from:
        raise ValueError("Mail delivery is not configured.")

    is_arabic = lang == "ar"
    subject = f"Your InfoBrains verification code: {code}"
    if is_arabic:
        plain_body = (
            "رمز التحقق الخاص بك\n\n"
            f"{code}\n\n"
            "ستنتهي صلاحية هذا الرمز خلال 3 دقائق. إذا لم تطلبه، يمكنك تجاهل هذا البريد بأمان."
        )
        content = "رمز التحقق الخاص بك"
        expiry = (
            "ستنتهي صلاحية هذا الرمز خلال 3 دقائق. إذا لم تطلبه، يمكنك تجاهل هذا البريد بأمان."
        )
        direction = ' lang="ar" dir="rtl"'
    else:
        plain_body = (
            "Your verification code\n\n"
            f"{code}\n\n"
            "This code expires in 3 minutes. If you did not request it, you can safely ignore this email."
        )
        content = "Your verification code"
        expiry = (
            "This code expires in 3 minutes. If you did not request it, you can safely ignore this email."
        )
        direction = ' lang="en"'

    html_body = (
        f"<!doctype html><html{direction}><head><meta charset=\"utf-8\"></head>"
        '<body style="font-family:system-ui,sans-serif">'
        f"<p>{html.escape(content)}</p>"
        f'<p style="font-family:monospace;font-size:32px;font-weight:bold;letter-spacing:4px">'
        f"{html.escape(code)}</p>"
        f"<p>{html.escape(expiry)}</p></body></html>"
    )
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = mail_from
    message["To"] = email
    message.set_content(plain_body)
    message.add_alternative(html_body, subtype="html")
    return message


def send_otp_message(message: EmailMessage, config: Mapping) -> None:
    gmail_user = str(config.get("GMAIL_USER") or "").replace("\r", " ").replace("\n", " ").strip()
    app_password = str(config.get("GMAIL_APP_PASSWORD") or "").strip()
    if not gmail_user or not app_password:
        raise ValueError("Mail delivery is not configured.")

    with smtplib.SMTP_SSL(
        GMAIL_SMTP_HOST,
        GMAIL_SMTP_PORT,
        timeout=SMTP_TIMEOUT_SECONDS,
        context=ssl.create_default_context(),
    ) as server:
        server.login(gmail_user, app_password)
        server.send_message(message)
