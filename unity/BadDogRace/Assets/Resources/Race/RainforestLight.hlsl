half3 RainforestHaze(half3 color, float3 positionWS)
{
    float distance = -TransformWorldToView(positionWS).z;
    half mist = saturate(1 - (distance * unity_FogParams.z + unity_FogParams.w));
    return lerp(color, unity_FogColor.rgb, mist * mist * (2 - mist));
}

// A fixed canopy casts pools of sunlight in world space, shared by the track and the textured foliage.
half3 RainforestLight(half3 color, float3 positionWS)
{
    float2 p = positionWS.xz + positionWS.y * float2(0.47, -0.32);
    float light = sin(p.x * 0.83 + sin(p.y * 1.16)) + cos(p.y * 0.72 + p.x * 0.49)
                + 0.55 * sin(dot(p, float2(2.35, -1.64))) + 0.32 * cos(dot(p, float2(5.14, 3.37)));
    half sun = smoothstep(0.56, 1.28, light);
    color *= lerp(half3(0.64, 0.79, 0.90), half3(1.64, 1.5, 1.02), sun);
    return RainforestHaze(color, positionWS);
}
