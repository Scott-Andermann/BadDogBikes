using System.Collections.Generic;
using UnityEngine;

/// Points on the ground, sorted into squares so that nearby ones are quick to find.
public class RoadGrid
{
    const float Size = 8f;
    readonly Dictionary<(int, int), List<Vector2>> squares = new();

    public RoadGrid(IEnumerable<Vector2> points)
    {
        foreach (var point in points)
        {
            var square = Square(point);
            if (!squares.TryGetValue(square, out var list)) squares[square] = list = new List<Vector2>();
            list.Add(point);
        }
    }

    /// Whether a point is closer to `at` than `within`.
    public bool Any(Vector2 at, float within)
    {
        var (x0, y0) = Square(at - Vector2.one * within);
        var (x1, y1) = Square(at + Vector2.one * within);
        for (var x = x0; x <= x1; x++)
            for (var y = y0; y <= y1; y++)
                if (squares.TryGetValue((x, y), out var list))
                    foreach (var point in list)
                        if (Vector2.Distance(point, at) < within) return true;
        return false;
    }

    static (int, int) Square(Vector2 p) => (Mathf.FloorToInt(p.x / Size), Mathf.FloorToInt(p.y / Size));
}
