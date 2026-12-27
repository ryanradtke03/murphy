# Packet format

The satellite and the ground only ever exchange raw bytes, so the link can damage them the way real radio does. `src/murphy/link/packets.py` is the only code that builds or reads them.

Multi-byte numbers are big-endian (the biggest byte comes first). Every packet has the same outer shape:

| Part | Type | Size | Notes |
|---|---|---|---|
| Satellite ID | uint16 | 2 | always `4D 55` ("MU") |
| Packet type | uint8 | 1 | 1 telemetry, 2 command, 3 reply |
| Fields | | varies | see below |
| Checksum | uint32 | 4 | CRC-32 of everything above |

The packet type is there because telemetry and replies come down the same link, so the ground has to tell them apart.

A packet is thrown away, with no reply, if its checksum, satellite ID, type, length, or any mode, action or result number is wrong.

## Telemetry (26 bytes, down, once a second)

`struct` layout: `>HBIIHHHhhB` plus a `>I` checksum.

| Field | Type | Size | Units |
|---|---|---|---|
| Sequence number | uint32 | 4 | counts up by 1, starts again at 0 after a reboot |
| Time | uint32 | 4 | seconds |
| Battery A | uint16 | 2 | millivolts |
| Battery B | uint16 | 2 | millivolts |
| Solar power | uint16 | 2 | milliwatts |
| Temperature A | int16 | 2 | hundredths of a degree C |
| Temperature B | int16 | 2 | hundredths of a degree C |
| Mode | uint8 | 1 | 0 normal, 1 safe |

Both sensors of each pair are sent, so the ground can see when they disagree. The satellite sends volts, and the ground works out battery %. A reading too big or too small for its field, which only a broken sensor gives, is sent as the closest number that fits.

## Command (12 bytes, up)

`struct` layout: `>HBIB` plus a `>I` checksum.

| Field | Type | Size | Values |
|---|---|---|---|
| Command ID | uint32 | 4 | chosen by the ground, and the same on every retry |
| Action | uint8 | 1 | 1 take photo, 2 fire thruster, 3 reboot |

## Reply (12 bytes, down)

`struct` layout: `>HBIB` plus a `>I` checksum.

| Field | Type | Size | Values |
|---|---|---|---|
| Command ID | uint32 | 4 | the command being answered |
| Result | uint8 | 1 | 0 done, 1 refused, 2 maybe done |

In safe mode the satellite refuses photos and thruster burns. It always accepts a reboot, and it sends the reply before going down.

## Retries

With no reply, the ground sends the same command again every 5 seconds, up to 10 times, always with the same ID. The satellite runs each ID once at most and answers a repeat with the same result as before.

The satellite saves the ID to storage that survives a reboot **before** it runs the command. If the same ID turns up again after a reboot, it answers "maybe done": the command was seen, but the reboot may have hit before it ran. The ground then has to check, and send a new command if it's still needed.
