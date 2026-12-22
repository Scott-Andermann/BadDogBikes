/// The look of a Route's roadside: what stands along the whole lap, and how to build each landmark its settings can name.
public abstract class SceneryTheme
{
    /// The theme a settings file names, or null if there is none by that name.
    public static SceneryTheme Named(string name) => name switch
    {
        "woods" => new WoodsTheme(),
        "race-night" => new RaceNightTheme(),
        _ => null,
    };

    public abstract bool Knows(string type);

    /// Builds everything into `scenery`. `spacing` is the distance between roadside posts; 0 leaves out the whole roadside.
    public abstract void Dress(RouteScenery scenery, float spacing);

    /// Whether the roadside can be built a stretch at a time, which a long Route needs. Those that can't are built whole at any length.
    public virtual bool ByStretch => false;

    /// Builds the roadside of one stretch, the same way every time. `Dress` has already run with no roadside.
    public virtual void DressStretch(RouteScenery scenery, Stretch stretch) { }
}
