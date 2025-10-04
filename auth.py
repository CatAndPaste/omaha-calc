from fastapi import HTTPException, Request, Response, status
from fastapi.security import HTTPBasic, HTTPBasicCredentials

from config import TOKEN, LOGIN, PASSWORD

security = HTTPBasic()


async def request_login(request: Request):
    credentials: HTTPBasicCredentials = await security(request)
    if credentials.username != LOGIN or credentials.password != PASSWORD:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Basic"},
        )
    return False


async def verify_token(request: Request):
    '''
    Returns True if the token is present and correct, otherwise awakens Basic Authentication.
    If Authentication failed, raises 401.
    If Authentication successful, returns False signaling that cookie must be set.
    '''
    token = request.cookies.get("token")
    if not token or token != TOKEN:
        return await request_login(request)
    return True


def attach_token(response: Response):
    return response.set_cookie(key="token", value=get_token(), path="/", max_age=180 * 24 * 3600)


def get_token():
    return TOKEN