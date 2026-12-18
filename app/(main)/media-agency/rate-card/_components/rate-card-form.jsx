"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ListingCoverUpload } from "./listing-cover-upload";
import { BillboardMapPicker } from "./billboard-map-picker";
import { agencyUsesFixedPackages } from "@/lib/media-agency-type";

const DURATION_PRESETS = {
  BILLBOARD: ["1 week", "4 weeks", "12 weeks"],
  DIGITAL: ["1 week", "2 weeks", "1 month"],
};

function emptyPackageRow(listingType) {
  return {
    id:
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `pkg-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    duration: listingType === "DIGITAL" ? "1 week" : "4 weeks",
    price: "",
  };
}

const fieldClass =
  "h-11 rounded-xl border-slate-200 bg-white shadow-none focus-visible:border-[#0055ff] focus-visible:ring-[#0055ff]/20";

const TYPE_COPY = {
  TV: {
    nameLabel: "Station name",
    namePlaceholder: "e.g. TV3, Joy Prime",
    networkLabel: "Network / group",
    networkPlaceholder: "e.g. Media General",
    locationPlaceholder: "e.g. Accra, Greater Accra",
    channelLabel: "Channel",
    channelPlaceholder: "e.g. Channel 3, DStv 154",
    showChannel: true,
    reachLabel: "Estimated reach",
    reachPlaceholder: "e.g. 2M+ viewers",
    pricePlaceholder: "e.g. ₵500–5,000",
    descriptionPlaceholder:
      "Describe the station, audience, and typical campaign fit…",
    slotsLabel: "Dayparts / time slots",
    slotsPlaceholder: "e.g. Prime Time, Morning Show",
    showSlots: true,
    demographicsPlaceholder: "e.g. Adults 25–54",
  },
  RADIO: {
    nameLabel: "Station name",
    namePlaceholder: "e.g. Joy FM, Citi FM",
    networkLabel: "Network / group",
    networkPlaceholder: "e.g. Multimedia Group",
    locationPlaceholder: "e.g. Accra, Greater Accra",
    channelLabel: "Frequency",
    channelPlaceholder: "e.g. 99.7 FM",
    showChannel: true,
    reachLabel: "Estimated reach",
    reachPlaceholder: "e.g. 2M+ listeners",
    pricePlaceholder: "e.g. ₵250–1,500",
    descriptionPlaceholder:
      "Describe the station, shows, and typical campaign fit…",
    slotsLabel: "Dayparts / time slots",
    slotsPlaceholder: "e.g. Morning Drive, Midday",
    showSlots: true,
    demographicsPlaceholder: "e.g. Adults 25–54",
  },
  DIGITAL: {
    nameLabel: "Publisher / platform",
    namePlaceholder: "e.g. Joy Online, Citi Digital",
    networkLabel: "Network / brand",
    networkPlaceholder: "e.g. Multimedia Group",
    locationPlaceholder: "e.g. Ghana, Accra",
    channelLabel: "Category / vertical",
    channelPlaceholder: "e.g. News · Digital, Business",
    showChannel: true,
    reachLabel: "Estimated reach / impressions",
    reachPlaceholder: "e.g. 2.5M monthly",
    pricePlaceholder: "e.g. ₵2,500+",
    descriptionPlaceholder:
      "Describe digital inventory — homepage, articles, newsletter, social…",
    slotsLabel: "Ad placements",
    slotsPlaceholder: "e.g. Homepage takeover, ROS banner",
    showSlots: true,
    demographicsPlaceholder: "e.g. News readers, Professionals 18–45",
  },
  BILLBOARD: {
    nameLabel: "Site name",
    namePlaceholder: "e.g. Airport Roundabout, Spintex Road",
    networkLabel: "Media owner / brand",
    networkPlaceholder: "e.g. Skyline Outdoor GH",
    locationPlaceholder: "e.g. Airport Roundabout, Accra",
    channelLabel: "Board type / size",
    channelPlaceholder: "e.g. Static 12m × 6m, Digital LED",
    showChannel: true,
    reachLabel: "Daily traffic / reach",
    reachPlaceholder: "e.g. 145K vehicles / day",
    pricePlaceholder: "e.g. ₵6,000+",
    descriptionPlaceholder:
      "Describe the site, orientation, lighting, and traffic context…",
    slotsLabel: "Facing / positions",
    slotsPlaceholder: "e.g. Dual-facing, Northbound",
    showSlots: true,
    demographicsPlaceholder: "e.g. Commuters, Airport traffic",
  },
  INFLUENCER_MARKETING: {
    nameLabel: "Talent / show name",
    namePlaceholder: "e.g. Brand show series",
    networkLabel: "Network / brand",
    networkPlaceholder: "e.g. Payollar Entertainment",
    locationPlaceholder: "e.g. Accra, Ghana",
    channelLabel: "Platform",
    channelPlaceholder: "e.g. Instagram, YouTube, TikTok",
    showChannel: true,
    reachLabel: "Estimated followers / reach",
    reachPlaceholder: "e.g. 500K followers",
    pricePlaceholder: "e.g. ₵3,000+",
    descriptionPlaceholder: "Describe the talent, content style, and audience…",
    slotsLabel: "Deliverables",
    slotsPlaceholder: "e.g. Reel, Story set, Live",
    showSlots: true,
    demographicsPlaceholder: "e.g. Gen Z, Lifestyle",
  },
  VIDEO_CLIPPING: {
    nameLabel: "Clipping product",
    namePlaceholder: "e.g. Match highlights package",
    networkLabel: "Network / brand",
    networkPlaceholder: "e.g. Sports desk",
    locationPlaceholder: "e.g. Accra, Ghana",
    channelLabel: "Format",
    channelPlaceholder: "e.g. Vertical short, Horizontal cutdown",
    showChannel: true,
    reachLabel: "Estimated views",
    reachPlaceholder: "e.g. 100K views / clip",
    pricePlaceholder: "e.g. ₵1,500+",
    descriptionPlaceholder: "Describe clipping turnaround, sports, or content types…",
    slotsLabel: "Clip types",
    slotsPlaceholder: "e.g. Highlight, Teaser, Recap",
    showSlots: true,
    demographicsPlaceholder: "e.g. Sports fans 18–35",
  },
};

const DEFAULT_COPY = {
  nameLabel: "Listing name",
  namePlaceholder: "e.g. Station, publisher, or site name",
  networkLabel: "Network / group",
  networkPlaceholder: "e.g. Media group or brand",
  locationPlaceholder: "e.g. Accra, Greater Accra",
  channelLabel: "Channel / category",
  channelPlaceholder: "e.g. Frequency, channel, or category",
  showChannel: true,
  reachLabel: "Estimated reach",
  reachPlaceholder: "e.g. 2M+ audience",
  pricePlaceholder: "e.g. ₵250–1,500",
  descriptionPlaceholder: "Describe this media listing…",
  slotsLabel: "Time slots / placements",
  slotsPlaceholder: "e.g. Morning Drive",
  showSlots: true,
  demographicsPlaceholder: "e.g. Adults 25–54",
};

function ChipField({
  label,
  value,
  onChange,
  onAdd,
  items,
  onRemove,
  placeholder,
}) {
  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium text-slate-700">{label}</Label>
      <div className="flex gap-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={cn(fieldClass, "min-w-0 flex-1")}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onAdd();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          onClick={onAdd}
          className="h-11 shrink-0 rounded-xl border-slate-200 px-3"
        >
          <Plus className="mr-1 h-4 w-4" />
          Add
        </Button>
      </div>
      {items.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <Badge
              key={item}
              className="gap-1 rounded-full border-0 bg-slate-100 px-2.5 py-1 font-medium text-slate-700"
            >
              {item}
              <button
                type="button"
                onClick={() => onRemove(item)}
                className="rounded-full p-0.5 hover:bg-slate-200 hover:text-rose-600"
                aria-label={`Remove ${item}`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function RateCardForm({
  mediaAgencyId,
  primaryMediaType = null,
  mediaTypes = [],
}) {
  const allowedTypes = Array.isArray(mediaTypes)
    ? mediaTypes.map((t) => String(t).toUpperCase()).filter(Boolean)
    : [];
  // Lock only when the agency has exactly one vertical
  const lockedType = allowedTypes.length === 1 ? allowedTypes[0] : null;
  const typeOptions =
    allowedTypes.length > 0
      ? allowedTypes
      : primaryMediaType
        ? [String(primaryMediaType).toUpperCase()]
        : [
            "TV",
            "RADIO",
            "BILLBOARD",
            "DIGITAL",
            "INFLUENCER_MARKETING",
            "VIDEO_CLIPPING",
          ];
  const [listingType, setListingType] = useState(
    lockedType || typeOptions[0] || ""
  );
  const [name, setName] = useState("");
  const [network, setNetwork] = useState("");
  const [location, setLocation] = useState("");
  const [frequency, setFrequency] = useState("");
  const [description, setDescription] = useState("");
  const [reach, setReach] = useState("");
  const [priceRange, setPriceRange] = useState("");
  const [timeSlots, setTimeSlots] = useState([]);
  const [currentTimeSlot, setCurrentTimeSlot] = useState("");
  const [demographics, setDemographics] = useState([]);
  const [currentDemographic, setCurrentDemographic] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [packageRows, setPackageRows] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (lockedType) setListingType(lockedType);
  }, [lockedType]);

  const copy = useMemo(
    () => TYPE_COPY[listingType] || DEFAULT_COPY,
    [listingType]
  );
  const usesPackages = agencyUsesFixedPackages(listingType);

  useEffect(() => {
    if (!usesPackages) {
      setPackageRows([]);
      return;
    }
    setPackageRows((rows) =>
      rows.length ? rows : [emptyPackageRow(listingType)]
    );
  }, [listingType, usesPackages]);

  const handleTypeChange = (nextType) => {
    setListingType(nextType);
    // Clear type-specific chips when switching so TV dayparts don't stick on Digital
    setTimeSlots([]);
    setCurrentTimeSlot("");
    if (nextType !== "BILLBOARD") {
      setLatitude(null);
      setLongitude(null);
    }
    if (agencyUsesFixedPackages(nextType)) {
      setPackageRows([emptyPackageRow(nextType)]);
    } else {
      setPackageRows([]);
    }
  };

  const addTimeSlot = () => {
    if (currentTimeSlot.trim() && !timeSlots.includes(currentTimeSlot.trim())) {
      setTimeSlots([...timeSlots, currentTimeSlot.trim()]);
      setCurrentTimeSlot("");
    }
  };

  const addDemographic = () => {
    if (
      currentDemographic.trim() &&
      !demographics.includes(currentDemographic.trim())
    ) {
      setDemographics([...demographics, currentDemographic.trim()]);
      setCurrentDemographic("");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!listingType || !name || !location) {
      toast.error("Please fill in all required fields");
      return;
    }
    if (
      listingType === "BILLBOARD" &&
      (latitude == null ||
        longitude == null ||
        !Number.isFinite(Number(latitude)) ||
        !Number.isFinite(Number(longitude)))
    ) {
      toast.error("Drop a map pin so buyers can find this billboard");
      return;
    }

    const packages = usesPackages
      ? packageRows
          .map((row) => ({
            name: String(row.duration || "").trim(),
            duration: String(row.duration || "").trim() || null,
            price: row.price === "" ? null : Number(row.price),
          }))
          .filter(
            (pkg) =>
              pkg.duration &&
              pkg.price != null &&
              Number.isFinite(pkg.price) &&
              pkg.price >= 0
          )
      : [];

    if (usesPackages && packages.length === 0) {
      const hasPartial = packageRows.some(
        (row) => String(row.duration || "").trim() || row.price !== ""
      );
      if (hasPartial) {
        toast.error("Each package needs a duration and price");
        return;
      }
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/media-agency/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaAgencyId,
          listingType,
          name,
          network,
          location,
          frequency: copy.showChannel ? frequency : "",
          description,
          reach,
          priceRange,
          timeSlots: copy.showSlots ? timeSlots : [],
          demographics,
          imageUrl: imageUrl || null,
          latitude: listingType === "BILLBOARD" ? latitude : null,
          longitude: listingType === "BILLBOARD" ? longitude : null,
          status: "ACTIVE",
          packages,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Failed to create listing");
      }

      toast.success(
        packages.length
          ? `Listing created with ${packages.length} package${packages.length === 1 ? "" : "s"}`
          : "Media listing created successfully!"
      );
      setListingType(lockedType || "");
      setName("");
      setNetwork("");
      setLocation("");
      setFrequency("");
      setDescription("");
      setReach("");
      setPriceRange("");
      setTimeSlots([]);
      setDemographics([]);
      setImageUrl("");
      setLatitude(null);
      setLongitude(null);
      setPackageRows(
        agencyUsesFixedPackages(lockedType)
          ? [emptyPackageRow(lockedType)]
          : []
      );
      window.location.reload();
    } catch (error) {
      console.error("Error creating listing:", error);
      toast.error(error.message || "Failed to create media listing");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <ListingCoverUpload value={imageUrl} onChange={setImageUrl} />

      <div className="grid gap-4 sm:grid-cols-2">
        {/* Single-vertical agencies inherit type; multi / admin pick from allowed */}
        {!lockedType ? (
          <div className="space-y-2">
            <Label
              htmlFor="listingType"
              className="text-sm font-medium text-slate-700"
            >
              Media type <span className="text-[#0055ff]">*</span>
            </Label>
            <Select
              value={listingType}
              onValueChange={handleTypeChange}
              required
            >
              <SelectTrigger className={fieldClass}>
                <SelectValue placeholder="Select media type" />
              </SelectTrigger>
              <SelectContent>
                {typeOptions.includes("TV") ? (
                  <SelectItem value="TV">TV</SelectItem>
                ) : null}
                {typeOptions.includes("RADIO") ? (
                  <SelectItem value="RADIO">Radio</SelectItem>
                ) : null}
                {typeOptions.includes("BILLBOARD") ? (
                  <SelectItem value="BILLBOARD">Billboard</SelectItem>
                ) : null}
                {typeOptions.includes("DIGITAL") ? (
                  <SelectItem value="DIGITAL">Digital</SelectItem>
                ) : null}
                {typeOptions.includes("INFLUENCER_MARKETING") ? (
                  <SelectItem value="INFLUENCER_MARKETING">
                    Influencer Marketing
                  </SelectItem>
                ) : null}
                {typeOptions.includes("VIDEO_CLIPPING") ? (
                  <SelectItem value="VIDEO_CLIPPING">Video Clipping</SelectItem>
                ) : null}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <div className={cn("space-y-2", lockedType && "sm:col-span-2")}>
          <Label htmlFor="name" className="text-sm font-medium text-slate-700">
            {copy.nameLabel} <span className="text-[#0055ff]">*</span>
          </Label>
          <Input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={copy.namePlaceholder}
            required
            className={fieldClass}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="network" className="text-sm font-medium text-slate-700">
            {copy.networkLabel}
          </Label>
          <Input
            id="network"
            value={network}
            onChange={(e) => setNetwork(e.target.value)}
            placeholder={copy.networkPlaceholder}
            className={fieldClass}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="location" className="text-sm font-medium text-slate-700">
            Location <span className="text-[#0055ff]">*</span>
          </Label>
          <Input
            id="location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={copy.locationPlaceholder}
            required
            className={fieldClass}
          />
        </div>

        {listingType === "BILLBOARD" ? (
          <div className="sm:col-span-2">
            <BillboardMapPicker
              required
              value={{ latitude, longitude }}
              onChange={({ latitude: lat, longitude: lng }) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
              onLocationLabel={(label) => {
                if (!location.trim()) setLocation(label);
              }}
            />
          </div>
        ) : null}

        {copy.showChannel ? (
          <div className="space-y-2">
            <Label htmlFor="frequency" className="text-sm font-medium text-slate-700">
              {copy.channelLabel}
            </Label>
            <Input
              id="frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
              placeholder={copy.channelPlaceholder}
              className={fieldClass}
            />
          </div>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="reach" className="text-sm font-medium text-slate-700">
            {copy.reachLabel}
          </Label>
          <Input
            id="reach"
            value={reach}
            onChange={(e) => setReach(e.target.value)}
            placeholder={copy.reachPlaceholder}
            className={fieldClass}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="priceRange" className="text-sm font-medium text-slate-700">
            Price range
          </Label>
          <Input
            id="priceRange"
            value={priceRange}
            onChange={(e) => setPriceRange(e.target.value)}
            placeholder={copy.pricePlaceholder}
            className={cn(fieldClass, "sm:max-w-sm")}
          />
          {listingType === "DIGITAL" || listingType === "BILLBOARD" ? (
            <p className="text-xs text-slate-400">
              Optional — marketplace can also show “From” using your package
              prices.
            </p>
          ) : null}
        </div>
      </div>

      {usesPackages ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#fafbfd] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <Label className="text-sm font-medium text-slate-700">
                Duration packages
              </Label>
              <p className="mt-0.5 text-xs text-slate-400">
                {listingType === "BILLBOARD"
                  ? "Flight lengths buyers can negotiate — e.g. 1 week, 4 weeks."
                  : "Placement durations buyers can negotiate — e.g. 1 week, 1 month."}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-full border-slate-200"
              onClick={() =>
                setPackageRows((rows) => [...rows, emptyPackageRow(listingType)])
              }
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add duration
            </Button>
          </div>

          {(DURATION_PRESETS[listingType] || []).length ? (
            <div className="flex flex-wrap gap-1.5">
              {(DURATION_PRESETS[listingType] || []).map((preset) => {
                const used = packageRows.some(
                  (row) =>
                    String(row.duration || "").trim().toLowerCase() ===
                    preset.toLowerCase()
                );
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={used}
                    onClick={() =>
                      setPackageRows((rows) => {
                        const kept = rows.filter(
                          (r) =>
                            String(r.duration || "").trim() || r.price !== ""
                        );
                        return [
                          ...kept,
                          {
                            ...emptyPackageRow(listingType),
                            duration: preset,
                          },
                        ];
                      })
                    }
                    className={cn(
                      "rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition",
                      used
                        ? "cursor-not-allowed bg-slate-100 text-slate-400 ring-slate-200"
                        : "bg-white text-slate-700 ring-slate-200 hover:bg-[#eef2ff] hover:text-[#0055ff] hover:ring-[#0055ff]/30"
                    )}
                  >
                    + {preset}
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="space-y-2">
            {packageRows.map((row) => (
              <div
                key={row.id}
                className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_140px_auto] sm:items-end"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-600">Duration</Label>
                  <Input
                    value={row.duration}
                    onChange={(e) =>
                      setPackageRows((rows) =>
                        rows.map((r) =>
                          r.id === row.id
                            ? { ...r, duration: e.target.value }
                            : r
                        )
                      )
                    }
                    placeholder={
                      listingType === "BILLBOARD" ? "4 weeks" : "1 week"
                    }
                    className={cn(fieldClass, "h-10")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-600">Price (₵)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.price}
                    onChange={(e) =>
                      setPackageRows((rows) =>
                        rows.map((r) =>
                          r.id === row.id ? { ...r, price: e.target.value } : r
                        )
                      )
                    }
                    placeholder={listingType === "BILLBOARD" ? "12000" : "8500"}
                    className={cn(fieldClass, "h-10")}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-10 w-10 shrink-0 rounded-full text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                  disabled={packageRows.length <= 1}
                  onClick={() =>
                    setPackageRows((rows) =>
                      rows.length <= 1
                        ? rows
                        : rows.filter((r) => r.id !== row.id)
                    )
                  }
                  aria-label="Remove duration package"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-400">
            Optional now — you can also add packages on the listing card after
            create.
          </p>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="description" className="text-sm font-medium text-slate-700">
          Description
        </Label>
        <Textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={copy.descriptionPlaceholder}
          rows={3}
          className="min-h-[96px] resize-y rounded-xl border-slate-200 bg-white shadow-none focus-visible:border-[#0055ff] focus-visible:ring-[#0055ff]/20"
        />
      </div>

      <div
        className={cn(
          "grid gap-4",
          copy.showSlots ? "lg:grid-cols-2" : "lg:grid-cols-1"
        )}
      >
        {copy.showSlots ? (
          <ChipField
            label={copy.slotsLabel}
            value={currentTimeSlot}
            onChange={setCurrentTimeSlot}
            onAdd={addTimeSlot}
            items={timeSlots}
            onRemove={(slot) => setTimeSlots(timeSlots.filter((s) => s !== slot))}
            placeholder={copy.slotsPlaceholder}
          />
        ) : null}
        <ChipField
          label="Target demographics"
          value={currentDemographic}
          onChange={setCurrentDemographic}
          onAdd={addDemographic}
          items={demographics}
          onRemove={(demo) =>
            setDemographics(demographics.filter((d) => d !== demo))
          }
          placeholder={copy.demographicsPlaceholder}
        />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
        <Button
          type="submit"
          disabled={isLoading}
          className="h-10 rounded-full bg-[#0055ff] px-5 text-white hover:bg-[#0046d4]"
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Creating…
            </>
          ) : (
            <>
              <Plus className="mr-2 h-4 w-4" />
              Create listing
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
