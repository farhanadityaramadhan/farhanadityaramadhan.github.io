# Figure 22: cash and unpaid bills on 31 December, 2017 to 2024
my_place <- "ID"          # Indonesia
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025

draw_balance(c("cash", "bills"), blues[c(2, 5)], my_place, my_prices)
