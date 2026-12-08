/* UserAvatar.jsx - the LAST component in the props-drilling chain.
   Dashboard -> ProfileCard -> UserAvatar
   It only needs user.avatarUrl and user.name, but it got them because
   "user" was passed down through ProfileCard (which just forwarded it). */
function UserAvatar({ user }) {
  if (user.avatarUrl) {
    // the photo uploaded with Multer, served by Express at /uploads/avatars/...
    return <img className="rx-avatar" src={user.avatarUrl} alt={user.name} />;
  }
  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return <div className="rx-avatar rx-avatar--initials">{initials}</div>;
}

export default UserAvatar;
