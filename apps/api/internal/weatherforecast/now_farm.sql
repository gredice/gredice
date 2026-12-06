SELECT latitude::text, longitude::text, snow_accumulation::text
FROM farms
ORDER BY (id::text = $1::text) DESC, created_at DESC
LIMIT 1;
