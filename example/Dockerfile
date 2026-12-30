# For hosts that run a container but have no folder of yours: the ready-made door, with this home in it.
FROM ghcr.io/alexvialabellander/aptus-auto-door
COPY . home
# Their disks belong to root.
USER root
ENTRYPOINT []
CMD ["/door/.venv/bin/python", "-m", "door"]
