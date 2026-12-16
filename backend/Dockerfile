FROM rust:1-slim AS builder
WORKDIR /app
COPY Cargo.toml ./
COPY models ./models
COPY src ./src
RUN cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /app/target/release/chrok-backend /usr/local/bin/chrok-backend
COPY models ./models
EXPOSE 8000
CMD ["chrok-backend"]
