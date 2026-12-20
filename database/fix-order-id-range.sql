-- Preserve existing rows and allow order IDs to grow beyond signed INT range.
ALTER TABLE `orders` MODIFY `id` BIGINT NOT NULL AUTO_INCREMENT;
ALTER TABLE `order_items` MODIFY `order_id` BIGINT NOT NULL;
ALTER TABLE `payments` MODIFY `order_id` BIGINT NOT NULL;
