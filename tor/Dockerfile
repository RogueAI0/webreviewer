FROM alpine:3.19
RUN apk add --no-cache tor
# torrc is bind-mounted at runtime from ./tor/torrc
CMD ["tor", "-f", "/etc/tor/torrc"]
