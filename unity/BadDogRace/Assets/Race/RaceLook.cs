using UnityEngine;

/// Shared materials for the toon look.
public static class RaceLook
{
    static Shader shader;
    static Shader Shader => shader ? shader : shader = Shader.Find("Race/Toon");

    public static Material Make(float emission = 0f, float outline = 0.03f)
    {
        var m = new Material(Shader);
        m.SetFloat("_Emission", emission);
        m.SetFloat("_OutlineWidth", outline);
        return m;
    }

    /// Replaces imported materials: names containing "Emissive" glow, everything else is toon-shaded.
    public static void Apply(GameObject root, Material solid, Material glow)
    {
        foreach (var r in root.GetComponentsInChildren<Renderer>())
        {
            var mats = r.sharedMaterials;
            for (var i = 0; i < mats.Length; i++)
                mats[i] = mats[i] && mats[i].name.Contains("Emissive") ? glow : solid;
            r.sharedMaterials = mats;
        }
    }
}
