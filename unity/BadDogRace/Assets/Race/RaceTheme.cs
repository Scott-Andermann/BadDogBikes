using UnityEngine;

/// Light and haze for each look. A track names its look in racing-line.json (`theme`); a Route's comes from its scenery settings, and is "blue-hour" unless they pick an environment.
public struct RaceTheme
{
    public Color fog, ambient, sun, gate;
    public float fogStart, fogEnd, bloom;

    public const string Default = "furnace";

    public static RaceTheme For(string track) => track switch
    {
        "blue-hour" or "race-night" => new RaceTheme // matches the skyline's lowest band, so the far shore melts into it
        {
            fog = Hex("#2E45B4"), ambient = new Color(0.36f, 0.4f, 0.68f), sun = new Color(0.78f, 0.82f, 1f),
            gate = Hex("#54DDF0"), fogStart = 70f, fogEnd = 360f, bloom = 1.7f,
        },
        "rainforest" => new RaceTheme
        {
            fog = Hex("#65C7B7"), ambient = new Color(0.46f, 0.7f, 0.58f), sun = new Color(1f, 1f, 0.93f),
            gate = Hex("#58EFF4"), fogStart = 6f, fogEnd = 78f, bloom = 0.85f,
        },
        "violet-heights" => new RaceTheme // sharper light than the other two: clear air, hard white moon
        {
            fog = Hex("#4A2F9A"), ambient = new Color(0.4f, 0.34f, 0.66f), sun = new Color(0.94f, 0.88f, 1f),
            gate = Hex("#F477DC"), fogStart = 100f, fogEnd = 380f, bloom = 1.5f,
        },
        "drive-in" => new RaceTheme // the fog is the sky's band at the horizon, as the glow draws it, so the desert melts into it
        {
            fog = Hex("#FA8656"), ambient = new Color(0.62f, 0.42f, 0.4f), sun = new Color(1f, 0.88f, 0.76f),
            gate = Hex("#FFB45C"), fogStart = 80f, fogEnd = 350f, bloom = 1.1f,
        },
        "low-tide" => new RaceTheme // the first bright one: the fog is the pale haze at the horizon, so the sea runs out into it
        {
            fog = Hex("#EDD3C2"), ambient = new Color(0.7f, 0.72f, 0.82f), sun = new Color(1f, 0.95f, 0.86f),
            gate = Hex("#FF9E6A"), fogStart = 130f, fogEnd = 315f, bloom = 0.7f,
        },
        "hothouse" => new RaceTheme // midnight: the fog is the sky's dark green at the horizon, and a greenish moon lights the jungle
        {
            fog = Hex("#13352F"), ambient = new Color(0.3f, 0.46f, 0.46f), sun = new Color(0.86f, 1f, 0.96f),
            gate = Hex("#4FF0B4"), fogStart = 90f, fogEnd = 360f, bloom = 1.6f,
        },
        _ => new RaceTheme
        {
            fog = Hex("#36224A"), ambient = new Color(0.35f, 0.3f, 0.5f), sun = new Color(1f, 0.78f, 0.62f),
            gate = new Color(1f, 0.64f, 0.37f), fogStart = 90f, fogEnd = 360f, bloom = 1.4f,
        },
    };

    static Color Hex(string s) => ColorUtility.TryParseHtmlString(s, out var c) ? c : Color.black;
}
