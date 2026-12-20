from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..deps import DB, CurrentUser, Staff
from ..models import Role, Service, User
from ..schemas import LoginIn, ServiceOut, TokenOut, UserOut
from ..security import create_access_token, verify_password

router = APIRouter(prefix="/api", tags=["auth"])


@router.post("/auth/login", response_model=TokenOut)
def login(body: LoginIn, db: DB) -> TokenOut:
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not user.active or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    return TokenOut(access_token=create_access_token(user.id, user.role.value), user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut)
def me(user: CurrentUser) -> User:
    return user


@router.get("/doctors", response_model=list[UserOut])
def doctors(db: DB, _: Staff) -> list[User]:
    return list(db.scalars(select(User).where(User.role == Role.doctor, User.active).order_by(User.name)))


@router.get("/services", response_model=list[ServiceOut])
def services(db: DB, _: Staff) -> list[Service]:
    return list(db.scalars(select(Service).order_by(Service.price)))
