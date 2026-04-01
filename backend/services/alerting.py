"""
Alert dispatch: email, Slack, and generic webhook.
All channels are fire-and-forget async tasks.
"""
import asyncio
import json
import httpx
import aiosmtplib
from email.message import EmailMessage
from typing import Optional
import structlog
from core.config import settings
from models.finding import Finding, RiskLevel

log = structlog.get_logger()


async def send_email_alert(finding: Finding, recipient: str) -> None:
    if not settings.SMTP_USER:
        return
    try:
        msg = EmailMessage()
        msg["Subject"] = f"[{finding.risk_level.upper()}] New finding: {finding.title or finding.source}"
        msg["From"] = settings.ALERT_FROM_EMAIL
        msg["To"] = recipient
        msg.set_content(
            f"Risk Level: {finding.risk_level}\n"
            f"Score: {finding.risk_score}/100\n"
            f"Source: {finding.source}\n"
            f"URL: {finding.source_url or 'N/A'}\n\n"
            f"Snippet:\n{finding.snippet or 'No snippet available'}\n\n"
            f"Found at: {finding.found_at}\n"
        )
        async with aiosmtplib.SMTP(hostname=settings.SMTP_HOST, port=settings.SMTP_PORT, start_tls=True) as smtp:
            await smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            await smtp.send_message(msg)
        log.info("email_alert_sent", finding_id=finding.id, recipient=recipient)
    except Exception as exc:
        log.error("email_alert_failed", finding_id=finding.id, error=str(exc))


async def send_slack_alert(finding: Finding, channel: Optional[str] = None) -> None:
    if not settings.SLACK_BOT_TOKEN:
        return
    channel = channel or settings.SLACK_DEFAULT_CHANNEL
    color_map = {
        RiskLevel.low: "#36a64f",
        RiskLevel.medium: "#ffb347",
        RiskLevel.high: "#ff6b6b",
        RiskLevel.critical: "#8b0000",
    }
    payload = {
        "channel": channel,
        "attachments": [
            {
                "color": color_map.get(finding.risk_level, "#cccccc"),
                "title": f"[{finding.risk_level.upper()}] {finding.title or 'New Finding'}",
                "text": finding.snippet or "No snippet available",
                "fields": [
                    {"title": "Source", "value": finding.source, "short": True},
                    {"title": "Risk Score", "value": str(finding.risk_score), "short": True},
                ],
                "footer": f"WebReviewer • {finding.found_at}",
            }
        ],
    }
    try:
        async with httpx.AsyncClient() as client:
            r = await client.post(
                "https://slack.com/api/chat.postMessage",
                json=payload,
                headers={"Authorization": f"Bearer {settings.SLACK_BOT_TOKEN}"},
                timeout=10,
            )
            r.raise_for_status()
        log.info("slack_alert_sent", finding_id=finding.id, channel=channel)
    except Exception as exc:
        log.error("slack_alert_failed", finding_id=finding.id, error=str(exc))


async def send_webhook_alert(finding: Finding, url: str) -> None:
    payload = {
        "id": finding.id,
        "source": finding.source,
        "source_url": finding.source_url,
        "risk_level": finding.risk_level,
        "risk_score": finding.risk_score,
        "title": finding.title,
        "snippet": finding.snippet,
        "found_at": str(finding.found_at),
    }
    try:
        async with httpx.AsyncClient() as client:
            r = await client.post(url, json=payload, timeout=10)
            r.raise_for_status()
        log.info("webhook_alert_sent", finding_id=finding.id, url=url)
    except Exception as exc:
        log.error("webhook_alert_failed", finding_id=finding.id, url=url, error=str(exc))


async def dispatch_alerts(finding: Finding, email: Optional[str] = None,
                          slack_channel: Optional[str] = None, webhook_url: Optional[str] = None) -> None:
    tasks = []
    if email:
        tasks.append(send_email_alert(finding, email))
    if slack_channel:
        tasks.append(send_slack_alert(finding, slack_channel))
    if webhook_url:
        tasks.append(send_webhook_alert(finding, webhook_url))
    if tasks:
        await asyncio.gather(*tasks, return_exceptions=True)
