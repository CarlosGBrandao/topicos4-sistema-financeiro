export const me = async (req, res) => {
  const { user } = req;
  res.json({
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt
    },
    error: null
  });
};
