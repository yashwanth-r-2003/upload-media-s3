import jwt from "jsonwebtoken";

const payload = {
  sub: "8abd62e3-da2c-48ca-b00f-1993cece676d",
  iat: 1765177044,
  exp: 1765180644,
  user: {
    id: "8abd62e3-da2c-48ca-b00f-1993cece676d",
    address: "0x25c4da4f9259abae62b4cce46752100e09657b2b",
    email: "yashwanth.r.261103@gmail.com",
    generated: true,
  },
};

const token = jwt.sign(payload, "test", { algorithm: "HS256" });

console.log(token);
