from ..extensions import db


class User(db.Model):
    """A student account (T-03, T-04, T-05) or a Platform Administrator (T-07)."""

    __tablename__ = "users"
    __table_args__ = (
        db.CheckConstraint("email = LOWER(email)", name="ck_users_email_lowercase"),
    )

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False)  # @itu.edu.tr, always lowercase
    password_hash = db.Column(db.String(255), nullable=False)  # bcrypt, never the password

    name = db.Column(db.String(100), nullable=False)
    department = db.Column(db.String(150))
    study_year = db.Column(db.SmallInteger)
    interests = db.Column(db.String(500))
    photo_url = db.Column(db.String(500))  # Cloudinary URL
    photo_public_id = db.Column(db.String(255))  # Cloudinary id, needed to delete the file

    is_verified = db.Column(db.Boolean, nullable=False, default=False, server_default=db.text("0"))  # e-mail verified
    is_admin = db.Column(db.Boolean, nullable=False, default=False, server_default=db.text("0"))  # Platform Administrator
    # What other users see of the user's clubs on their profile (T-05). The owner and
    # Platform Administrators always see everything. One field, so roles cannot be
    # shown while clubs are hidden.
    club_visibility = db.Column(
        db.Enum("clubs_and_roles", "clubs_only", "hidden", name="club_visibility"),
        nullable=False,
        default="clubs_and_roles",
        server_default="clubs_and_roles",
    )
    sessions_valid_after = db.Column(db.DateTime)  # UTC; tokens issued before this are rejected
    last_email_sent_at = db.Column(db.DateTime)  # UTC; 30-second rate limit for verification/reset e-mails
    created_at = db.Column(db.DateTime, nullable=False, server_default=db.text("CURRENT_TIMESTAMP"))

    memberships = db.relationship("Membership", back_populates="user", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "email": self.email,
            "name": self.name,
            "verified": self.is_verified,
            "is_admin": self.is_admin,
            "department": self.department,
            "study_year": self.study_year,
            "interests": self.interests,
            "photo_url": self.photo_url,
            "club_visibility": self.club_visibility,
            "created_at": self.created_at.strftime("%Y-%m-%dT%H:%M:%SZ") if self.created_at else None,
        }

    def to_public_dict(self):
        """Read-only public profile fields shown to other logged-in users (FR-20, FR-22)."""
        return {
            "id": self.id,
            "name": self.name,
            "department": self.department,
            "study_year": self.study_year,
            "interests": self.interests,
            "photo_url": self.photo_url,
        }

    def __repr__(self):
        return f"<User {self.email}>"
