# Figure 23: loans to repay, and transfers that the central government still had to pay
my_place <- "ID"          # Indonesia
my_prices <- "nominal"    # "nominal": as in the data, or "real": in prices of 2025

draw_balance(c("debts", "centre_owes"), blues[c(4, 2)], my_place, my_prices)
