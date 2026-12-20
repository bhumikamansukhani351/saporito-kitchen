-- Demo menu rows only. Import after schema.sql.
INSERT INTO `products` (`id`, `name`, `description`, `price`, `sale_price`, `quantity`, `image`, `category`, `type`) VALUES
(1, 'Prawn Pizza', 'A crisp, golden crust topped with tender prawns, melted mozzarella, and savory seasoning for a rich, satisfying bite.', 20.00, NULL, 0, 'f1.png', 'Pizza', 'Non-veg'),
(2, 'Classic Cheese Burger', 'A seasoned chicken patty layered with melted cheese and fresh vegetables, tucked into a soft toasted bun.', 15.00, 12.00, 0, 'f2.png', 'Burger', 'Non-veg'),
(3, 'Margherita Cheese Pizza', 'A classic combination of tangy tomato sauce and melted mozzarella on a crisp, golden pizza crust.', 14.00, 11.90, 0, 'f3.png', 'Pizza', 'Veg'),
(4, 'Olive Pasta', 'Creamy pasta tossed with briny olives, fragrant herbs, and savory seasoning for a smooth Mediterranean-inspired finish.', 15.00, NULL, 0, 'f4.png', 'Pasta', 'Veg'),
(5, 'French Fries', 'Golden potato fries, crisp on the outside and tender inside, finished with a light savory seasoning.', 11.00, NULL, 0, 'f5.png', 'Fries', 'Veg'),
(6, 'Mix Pizza', 'A generous mix of vegetable toppings, savory seasoning, and melted cheese across a crisp, golden crust.', 22.00, NULL, 0, 'f6.png', 'Pizza', 'Non-veg'),
(7, 'Veg Cheese Burger', 'A crisp vegetable patty layered with melted cheese and fresh vegetables, served in a soft toasted bun.', 12.00, NULL, 0, 'f7.png', 'Burger', 'Veg'),
(8, 'Veg Burger', 'A satisfying vegetable patty with cheese and fresh vegetables in a soft bun, bringing crisp texture and savory flavor together.', 11.00, NULL, 0, 'f8.png', 'Burger', 'Veg'),
(9, 'Cheese Burst Pasta', 'Tender pasta coated in rich tomato sauce and melted cheese for a warm, full-bodied, comforting flavor.', 19.00, NULL, 0, 'f9.png', 'Pasta', 'Veg');
