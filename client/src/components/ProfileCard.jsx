/* ProfileCard.jsx - PROPS DRILLING example.
   Dashboard passes "user" here as a prop. ProfileCard shows the name and
   email, and then passes the SAME user prop further down to UserAvatar.
   If many levels did this it would get messy - that is why we also have
   UserContext (see context/UserContext.jsx), which Navbar uses instead. */
import UserAvatar from "./UserAvatar.jsx";

function ProfileCard({ user, level }) {
  return (
    <div className="panel-card rx-profile">
      <UserAvatar user={user} />
      <div>
        <h2>{user.name}</h2>
        <p className="rx-muted">{user.email}</p>
        <span className={"level-pill level-pill--" + level.toLowerCase()}>{level}</span>
        {user.role === "admin" && <span className="rx-role">Admin</span>}
      </div>
    </div>
  );
}

export default ProfileCard;
