# Speed Trap feedback

| Treatment | Approach and brake point | Corner result |
| --- | --- | --- |
| Painted Braking Zone | Road arrows mark the approach. The calculated braking point moves with speed and slope, so the arrows can’t communicate when to stop pedaling. | The road markings have already passed by corner entry. |
| Unity gantry and Spill animation | The gantry gives the target speed in the world. Amber and green show approach status. Red flashes when braking is urgent and stays steady with Reduce Motion. | Green and red distinguish outcomes. The shards and Spill poses add context in motion but can leave the camera’s view. |
| Shared ride HUD (chosen) | A larger, opaque, bordered status shows the target and distance above the controls. The central countdown and “STOP PEDALING” block remain in the rider’s line of sight. | The same status shows a check for a clear or a cross and the Spill name for a failure. These cues remain static with Reduce Motion. |

The painted zone and gantry continue to locate the corner in the world. The HUD carries the instructions and outcome, with optional short sounds for the warning and judged result. The warning uses the dynamic warning threshold that lights the gantry.
