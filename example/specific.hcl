# The door on https://specific.dev. docs/hosting.md says how.
build "door" {
  dockerfile = "Dockerfile"
}

secret "door_username" {}
secret "door_password" {}

service "door" {
  build   = build.door
  command = "/door/.venv/bin/python -m door"

  endpoint {
    public = true
    health_check { path = "/" }
  }

  volume "data" {}

  env = {
    PORT          = port
    DOOR_DATA     = volume.data.path
    DOOR_USERNAME = secret.door_username
    DOOR_PASSWORD = secret.door_password
  }
}
