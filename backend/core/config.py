from pydantic_settings import BaseSettings
from typing import List, Union


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite+aiosqlite:///./webreviewer_dev.db"
    REDIS_URL: str = "redis://localhost:6379/0"
    SECRET_KEY: str = "change-me"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    ALERT_FROM_EMAIL: str = ""

    SLACK_BOT_TOKEN: str = ""
    SLACK_DEFAULT_CHANNEL: str = "#security-alerts"

    HAVE_I_BEEN_PWNED_API_KEY: str = ""
    INTELX_API_KEY: str = ""
    SHODAN_API_KEY: str = ""
    VIRUSTOTAL_API_KEY: str = ""

    # TOR
    TOR_SOCKS_HOST: str = "127.0.0.1"
    TOR_SOCKS_PORT: int = 9050
    TOR_CONTROL_HOST: str = "127.0.0.1"
    TOR_CONTROL_PORT: int = 9051
    TOR_CONTROL_PASSWD: str = "webreviewer"

    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"
    # Accepts both JSON array and comma-separated string from .env
    CORS_ORIGINS: Union[List[str], str] = ["http://localhost:5173", "http://localhost:3000"]

    @property
    def cors_origins_list(self) -> List[str]:
        if isinstance(self.CORS_ORIGINS, str):
            return [o.strip() for o in self.CORS_ORIGINS.split(",")]
        return self.CORS_ORIGINS

    class Config:
        env_file = ".env"


settings = Settings()
