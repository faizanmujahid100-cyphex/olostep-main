"use client";
import {
  APIProvider,
  Map,
  AdvancedMarker,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { useEffect, useState } from "react";

function Match({ query }) {
  const places = useMapsLibrary("places");
  const [match, setMatch] = useState(null);
  useEffect(() => {
    if (!places) return;
    let current = true;
    places.Place.searchByText({
      textQuery: query,
      fields: ["location", "displayName", "formattedAddress", "googleMapsURI"],
      maxResultCount: 1,
    })
      .then(({ places }) => {
        if (current)
          setMatch(
            places[0]?.location
              ? places[0]
              : "No matching Google listing. Try the external search.",
          );
      })
      .catch(() => {
        if (current)
          setMatch(
            "Google Places lookup failed. Check API access, billing and browser restrictions.",
          );
      });
    return () => {
      current = false;
    };
  }, [places, query]);
  if (!match) return <p role="status">Locating business…</p>;
  if (typeof match === "string") return <p>{match}</p>;
  const position = match.location.toJSON();
  return (
    <div className="placeMatch">
      <Map
        mapId="DEMO_MAP_ID"
        defaultCenter={position}
        defaultZoom={15}
        gestureHandling="cooperative"
        streetViewControl={false}
        mapTypeControl={false}
        style={{ height: 245 }}
      >
        <AdvancedMarker position={position} title={match.displayName} />
      </Map>
      <div>
        <small>Suggested Google Maps match · verify address</small>
        <a href={match.googleMapsURI} target="_blank" rel="noreferrer">
          {match.displayName} ↗
        </a>
        <small>{match.formattedAddress}</small>
      </div>
    </div>
  );
}
export default function PlacesLive({ apiKey, query }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <p>Google Maps failed to load. Check your browser key and network.</p>
    );
  return (
    <APIProvider apiKey={apiKey} onError={() => setFailed(true)}>
      <Match key={query} query={query} />
    </APIProvider>
  );
}
