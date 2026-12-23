import React from 'react';
import KeyboardSafeView from '../../../components/common/KeyboardSafeView';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, ActivityIndicator, Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { usePropertyStore, Property, PropertyDocFile } from '../../../store/propertyStore';
import PropertyDocumentsUploader from '../../../components/properties/PropertyDocumentsUploader';
import { PendingDoc } from '../../../utils/propertyDocs';
import { colors } from '../../../theme/colors';
import { typography } from '../../../theme/typography';
import { spacing } from '../../../theme/spacing';

// ── Constants ─────────────────────────────────────────────────────────────────
const PROPERTY_TYPES   = ['1RK','1BHK','1.5 BHK','2BHK','2.5 BHK','3BHK','3.5 BHK','4BHK+','Shop','Plot','Commercial'];
const LISTING_TYPES    = ['Sale','Rent'];
const FURNISHING_OPTS  = ['Unfurnished','Semi-Furnished','Full Furnished'];
const PARKING_OPTS     = ['Open','Covered','Common','None'];
const WATER_OPTS       = ['Municipal Corporation','Gram Panchayat','Tanker','Boring'];
const SANCTION_OPTS    = ['Yes','No'];
const LIFT_OPTS        = ['Yes','No'];
const FACING_OPTS      = ['North','South','East','West','North-East','North-West','South-East','South-West'];
const POSSESSION_OPTS  = ['Ready to Move','Under Construction'];
const PROPERTY_AGE_OPTS= ['New','Less than 1 year','1–3 years','3–5 years','5–10 years','10+ years'];

const AMENITY_OPTIONS = [
  'Swimming Pool','Gym','Clubhouse','Garden','Security','CCTV',
  'Power Backup','Terrace','Visitor Parking','Kids Play Area',
  'Jogging Track','Amphitheatre','Indoor Games Room','Yoga Room',
  'Library','Co-working Space','EV Charging','Solar Panels',
  'Rainwater Harvesting','STP Plant','Gas Pipeline','Intercom',
  'Fire Safety','Gated Community','Party Hall',
];

// Document options split by property category
const DOC_TYPES = ['Resale', 'New'] as const;
type DocType = typeof DOC_TYPES[number];

const RESALE_DOCUMENTS = [
  'Agreement Copy','Society Reg Certificate','Share Certificate (if required)',
  'Light Bill','Tax Receipt','NA Order',
  'Commencement Certificate','Completion Certificate',
];
const NEW_DOCUMENTS = [
  'RERA Certificate','NA Order',
  'Commencement Certificate','Car Parking Letter (if required)',
];
const DOCUMENT_OPTIONS_MAP: Record<DocType, string[]> = {
  Resale: RESALE_DOCUMENTS,
  New:    NEW_DOCUMENTS,
};

const FLOOR_OPTIONS = ['Ground', ...Array.from({length:99},(_,i)=>String(i+1))];

// ── Helpers ───────────────────────────────────────────────────────────────────
function asText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(String).join(', ');
  if (typeof v === 'object') return '';
  return String(v);
}
function asArr(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(asText).filter(Boolean);
  if (typeof v === 'string') return v.split(',').map(s=>s.trim()).filter(Boolean);
  return [];
}
function propertyName(p:any): string {
  return asText(p?.projectName ?? p?.society ?? p?.name);
}
function formatPriceDisplay(raw:string): string {
  const n = parseFloat(raw.replace(/[^0-9.]/g,''));
  if (isNaN(n)||!raw) return '';
  if (n>=10000000) return `₹${(n/10000000).toFixed(2)} Cr`;
  if (n>=100000)   return `₹${(n/100000).toFixed(2)} L`;
  if (n>0)         return `₹${n.toLocaleString('en-IN')}`;
  return '';
}
function getOrdinal(n:number){ const s=['th','st','nd','rd'],v=n%100; return s[(v-20)%10]||s[v]||s[0]; }

// ── Sub-components ────────────────────────────────────────────────────────────
const SectionHeader = ({icon,title}:{icon:string;title:string}) => (
  <View style={s.sectionHeader}>
    <Ionicons name={icon as any} size={16} color={colors.primary}/>
    <Text style={s.sectionTitle}>{title}</Text>
  </View>
);

const Field = ({label,required,hint,children}:{label:string;required?:boolean;hint?:string;children:React.ReactNode}) => (
  <View style={s.field}>
    <Text style={s.label}>
      {label}{required?<Text style={{color:'#EF4444'}}> *</Text>:null}
      {hint?<Text style={s.labelHint}> ({hint})</Text>:null}
    </Text>
    {children}
  </View>
);

const TInput = ({value,onChange,placeholder,keyboardType,multiline,onFocus}:{value:string;onChange:(v:string)=>void;placeholder?:string;keyboardType?:any;multiline?:boolean;onFocus?:()=>void}) => (
  <TextInput
    style={[s.input,multiline&&s.inputMulti]}
    value={value} onChangeText={onChange}
    placeholder={placeholder||''} placeholderTextColor={colors.textLight}
    keyboardType={keyboardType||'default'} multiline={multiline}
    numberOfLines={multiline?3:1}
    onFocus={onFocus}
  />
);

const OptionPicker = ({options,value,onChange}:{options:string[];value:string;onChange:(v:string)=>void}) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.optionScroll}>
    <View style={s.optionRow}>
      {options.map(opt=>(
        <TouchableOpacity key={opt} style={[s.chip,value===opt&&s.chipActive]} onPress={()=>onChange(opt)}>
          <Text style={[s.chipText,value===opt&&s.chipTextActive]}>{opt}</Text>
        </TouchableOpacity>
      ))}
    </View>
  </ScrollView>
);

const MultiPicker = ({options,values,onChange}:{options:string[];values:string[];onChange:(v:string[])=>void}) => (
  <View style={s.multiWrap}>
    {options.map(opt=>{
      const sel = values.includes(opt);
      return (
        <TouchableOpacity key={opt} style={[s.chip,sel&&s.chipActive]} onPress={()=>sel?onChange(values.filter(v=>v!==opt)):onChange([...values,opt])}>
          {sel&&<Ionicons name="checkmark" size={11} color="#fff"/>}
          <Text style={[s.chipText,sel&&s.chipTextActive]}>{opt}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const FloorPicker = ({value,onChange}:{value:string;onChange:(v:string)=>void}) => {
  const [open,setOpen] = React.useState(false);
  return (
    <View>
      <TouchableOpacity style={s.dropBtn} onPress={()=>setOpen(!open)}>
        <Text style={value?s.dropVal:s.dropPlaceholder}>{value||'Select floor'}</Text>
        <Ionicons name={open?'chevron-up':'chevron-down'} size={16} color={colors.textSecondary}/>
      </TouchableOpacity>
      {open&&(
        <View style={s.dropList}>
          <ScrollView style={{maxHeight:200}} nestedScrollEnabled>
            {FLOOR_OPTIONS.map(f=>(
              <TouchableOpacity key={f} style={[s.dropItem,value===f&&s.dropItemActive]} onPress={()=>{onChange(f);setOpen(false);}}>
                <Text style={[s.dropItemText,value===f&&{color:colors.primary,fontWeight:'600'}]}>
                  {f==='Ground'?'Ground Floor':`${f}${getOrdinal(Number(f))} Floor`}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
};

const PriceField = ({label,required,hint,value,onChange,suffix}:{label:string;required?:boolean;hint?:string;value:string;onChange:(v:string)=>void;suffix?:string}) => {
  const display = formatPriceDisplay(value);
  return (
    <Field label={label} required={required} hint={hint}>
      <View style={s.priceRow}>
        <TextInput
          style={[s.input,{flex:1}]} value={value} onChangeText={onChange}
          placeholder="e.g. 5500000" placeholderTextColor={colors.textLight}
          keyboardType="numeric"
        />
        {display?(
          <View style={s.priceBadge}>
            <Text style={s.priceBadgeText}>{display}{suffix||''}</Text>
          </View>
        ):null}
      </View>
    </Field>
  );
};

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function AddPropertyScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const editProp: Property|undefined = route.params?.property;
  const isEdit = !!editProp;
  const {createProperty,updateProperty,uploadDocuments,deleteDocument} = usePropertyStore();

  // Uploaded document files (private, max 5 MB each)
  const [existingDocs, setExistingDocs] = React.useState<PropertyDocFile[]>(editProp?.documentFiles || []);
  const [pendingDocs,  setPendingDocs]  = React.useState<PendingDoc[]>([]);

  const handleDeleteExistingDoc = async (d: PropertyDocFile) => {
    try {
      const left = await deleteDocument(editProp!._id, d._id);
      setExistingDocs(left);
    } catch (e:any) {
      Alert.alert('Error', e?.response?.data?.message || e.message);
    }
  };
  const [saving,setSaving] = React.useState(false);
  const scrollRef = React.useRef<ScrollView>(null);

  // ── Form State ──────────────────────────────────────────────────────────────
  const [projectName,  setProjectName]  = React.useState(propertyName(editProp));
  const [listingType,  setListingType]  = React.useState(asText(editProp?.listingType)||'Sale');
  const [propertyType, setPropertyType] = React.useState(asText(editProp?.propertyType));
  const [location,     setLocation]     = React.useState(asText(editProp?.location));
  const [nearbyLocalities, setNearbyLocalities] = React.useState(asText(editProp?.nearbyLocalities));

  // Price (sale)
  const [price,        setPrice]        = React.useState(asText(editProp?.price));
  const [maintenance,  setMaintenance]  = React.useState(asText(editProp?.maintenance));
  // Rent-specific

  const [securityDeposit, setSecurityDeposit] = React.useState(asText(editProp?.securityDeposit));

  // Possession
  const [possession,        setPossession]        = React.useState(asText(editProp?.possession));
  const [possessionDateObj, setPossessionDateObj] = React.useState<Date|undefined>(
    editProp?.possessionDate ? new Date(editProp.possessionDate as any) : undefined,
  );
  const [showDatePicker,    setShowDatePicker]    = React.useState(false);
  const [propertyAge,       setPropertyAge]       = React.useState(asText(editProp?.propertyAge));

  // Documents
  const [docType,   setDocType]   = React.useState<DocType>('Resale');
  const [documents, setDocuments] = React.useState<string[]>(asArr(editProp?.documents));

  // Building
  const [floor,        setFloor]        = React.useState(asText(editProp?.floor));
  const [carpetArea,   setCarpetArea]   = React.useState(asText(editProp?.carpetArea));
  const [buildupArea,  setBuildupArea]  = React.useState(asText(editProp?.buildupArea));
  const [sanction,     setSanction]     = React.useState(asText(editProp?.sanction));
  const [parking,      setParking]      = React.useState(asText(editProp?.parking));
  const [water,        setWater]        = React.useState(asText(editProp?.water));
  const [furnishing,   setFurnishing]   = React.useState(asText(editProp?.furnishing));
  const [flatConfig,   setFlatConfig]   = React.useState(asText(editProp?.flatConfig));
  const [buildingArea, setBuildingArea] = React.useState(asText(editProp?.buildingArea));
  const [totalFloors,  setTotalFloors]  = React.useState(asText(editProp?.totalFloors));
  const [flatsOnFloor, setFlatsOnFloor] = React.useState(asText(editProp?.flatsOnFloor));
  const [lift,         setLift]         = React.useState(asText(editProp?.lift));
  const [wings,        setWings]        = React.useState(asText(editProp?.wings));
  const [facing,       setFacing]       = React.useState(asText(editProp?.facing));
  const [amenities,    setAmenities]    = React.useState<string[]>(asArr(editProp?.amenities));
  const [ownerName,    setOwnerName]    = React.useState(asText(editProp?.ownerName));
  const [ownerPhone,   setOwnerPhone]   = React.useState(asText(editProp?.ownerPhone));
  const [tenantPhone,  setTenantPhone]  = React.useState(asText(editProp?.tenantPhone));
  const [gmapsLink,    setGmapsLink]    = React.useState(asText(editProp?.gmapsLink));
  const [notes,        setNotes]        = React.useState(asText(editProp?.notes));

  const isRent = listingType === 'Rent';

  const possessionDateStr = possessionDateObj
    ? possessionDateObj.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : '';

  const validate = () => {
    if (!projectName.trim())              return 'Society/Project Name is required';
    if (!propertyType)                    return 'Property Type is required';
    if (!location.trim())                 return 'Location is required';
    if (!price.trim())                    return 'Price is required';
    if (!floor && propertyType!=='Plot')  return 'Floor is required';
    if (!sanction)                        return 'Sanction is required';
    if (!parking)                         return 'Parking is required';
    if (!water)                           return 'Water source is required';
    return null;
  };

  const handleSave = async () => {
    const err = validate();
    if (err) { Alert.alert('Incomplete', err); return; }

    const payload: Partial<Property> = {
      projectName, listingType: listingType as 'Sale'|'Rent',
      propertyType, location, nearbyLocalities,
      price,
      maintenance: maintenance||undefined,
      securityDeposit: isRent&&securityDeposit ? securityDeposit : undefined,
      possession: possession as any, possessionDate: possession==='Under Construction'&&possessionDateStr ? possessionDateStr : undefined,
      propertyAge: propertyAge||undefined,
      documents,
      floor, carpetArea, buildupArea,
      sanction: sanction as any, parking: parking as any, water: water as any,
      furnishing: furnishing as any, flatConfig,
      buildingArea, totalFloors, flatsOnFloor,
      lift: lift as any, wings, facing, amenities,
      ownerName, ownerPhone, tenantPhone, gmapsLink, notes,
    };

    try {
      setSaving(true);
      let propertyId = editProp?._id;
      if (isEdit) await updateProperty(editProp!._id, payload);
      else {
        const created = await createProperty(payload);
        propertyId = created?._id;
      }

      // Upload attached documents after the property exists
      if (pendingDocs.length) {
        if (!propertyId) {
          Alert.alert('Property saved', 'Documents could not be uploaded. Open the property, tap Edit and add them again.');
        } else {
          try {
            await uploadDocuments(propertyId, pendingDocs.map(d=>({uri:d.uri,name:d.name,type:d.mimeType})));
          } catch (e:any) {
            Alert.alert(
              'Property saved',
              `But the documents failed to upload: ${e?.response?.data?.message || e.message}\n\nOpen the property, tap Edit and add them again.`,
            );
          }
        }
      }
      navigation.goBack();
    } catch (e:any) {
      Alert.alert('Error', e?.response?.data?.message || e.message);
    } finally { setSaving(false); }
  };

  return (
    <SafeAreaView style={s.container} edges={['top']}>
      <View style={s.navHeader}>
        <TouchableOpacity onPress={()=>navigation.goBack()} style={s.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary}/>
        </TouchableOpacity>
        <Text style={s.navTitle}>{isEdit?'Edit Property':'Add Property'}</Text>
        <TouchableOpacity style={s.saveHdrBtn} onPress={handleSave} disabled={saving}>
          {saving?<ActivityIndicator size="small" color={colors.white}/>:<Text style={s.saveHdrText}>Save</Text>}
        </TouchableOpacity>
      </View>

      <KeyboardSafeView style={{flex:1}}>
        <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">

          {/* ═══ 1 — Listing Type & Identity ════════════════════════════ */}
          <SectionHeader icon="pricetag" title="Listing Details"/>
          <View style={s.section}>
            <Field label="Listing Type" required>
              <OptionPicker options={LISTING_TYPES} value={listingType} onChange={setListingType}/>
            </Field>
            <Field label="Society / Project Name" required>
              <TInput value={projectName} onChange={setProjectName} placeholder="e.g. Green Valley CHS"/>
            </Field>
            <Field label="Property Type" required>
              <OptionPicker options={PROPERTY_TYPES} value={propertyType} onChange={(v)=>{setPropertyType(v);if(v==='Plot')setFloor('');}}/>
            </Field>
            <Field label="Location" required>
              <TInput value={location} onChange={setLocation} placeholder="e.g. Baner, Pune"/>
            </Field>
            <Field label="Nearby Localities" hint="optional">
              <TInput value={nearbyLocalities} onChange={setNearbyLocalities} placeholder="e.g. Aundh, Balewadi, Wakad"/>
            </Field>
          </View>

          {/* ═══ 2 — Price ═══════════════════════════════════════════════ */}
          <SectionHeader icon="cash" title={isRent ? 'Rent & Deposit' : 'Price'}/>
          <View style={s.section}>
            <PriceField label={isRent ? 'Expected Rent / Asking Price (₹)' : 'Listing Price (₹)'} required value={price} onChange={setPrice}/>
            {isRent && (
              <>
                
                <PriceField label="Security Deposit (₹)" value={securityDeposit} onChange={setSecurityDeposit}/>
              </>
            )}
            <PriceField label="Maintenance Charges (₹/month)"  value={maintenance} onChange={setMaintenance} suffix="/mo"/>
          </View>

          {/* ═══ 3 — Possession ══════════════════════════════════════════ */}
          <SectionHeader icon="home" title="Possession & Age"/>
          <View style={s.section}>
            <Field label="Possession Status">
              <OptionPicker options={POSSESSION_OPTS} value={possession} onChange={setPossession}/>
            </Field>
            {possession==='Under Construction' && (
              <Field label="Expected Possession Date" hint="optional">
                <TouchableOpacity style={s.dateBtn} onPress={()=>setShowDatePicker(true)}>
                  <Ionicons name="calendar-outline" size={16} color={possessionDateObj?colors.primary:colors.textLight}/>
                  <Text style={possessionDateObj?s.dateVal:s.datePlaceholder}>
                    {possessionDateObj
                      ? possessionDateObj.toLocaleDateString('en-IN',{month:'long',year:'numeric'})
                      : 'Select expected date'}
                  </Text>
                  {possessionDateObj&&(
                    <TouchableOpacity onPress={()=>setPossessionDateObj(undefined)} hitSlop={{top:8,bottom:8,left:8,right:8}}>
                      <Ionicons name="close-circle" size={16} color={colors.textLight}/>
                    </TouchableOpacity>
                  )}
                </TouchableOpacity>
                {showDatePicker&&(
                  <DateTimePicker
                    value={possessionDateObj||new Date()}
                    mode="date"
                    display={Platform.OS==='ios'?'spinner':'default'}
                    minimumDate={new Date()}
                    onChange={(_evt,date)=>{
                      if(Platform.OS!=='ios') setShowDatePicker(false);
                      if(date) setPossessionDateObj(date);
                    }}
                  />
                )}
                {showDatePicker&&Platform.OS==='ios'&&(
                  <TouchableOpacity style={s.dateDoneBtn} onPress={()=>setShowDatePicker(false)}>
                    <Text style={s.dateDoneText}>Done</Text>
                  </TouchableOpacity>
                )}
              </Field>
            )}
            <Field label="Property Age">
              <OptionPicker options={PROPERTY_AGE_OPTS} value={propertyAge} onChange={setPropertyAge}/>
            </Field>
          </View>

          {/* ═══ 4 — Specs ═══════════════════════════════════════════════ */}
          <SectionHeader icon="resize" title="Area & Specifications"/>
          <View style={s.section}>
            {propertyType!=='Plot'&&(
              <Field label="Floor" required>
                <FloorPicker value={floor} onChange={setFloor}/>
              </Field>
            )}
            <View style={s.row2}>
              <View style={{flex:1}}><Field label="Carpet Area"><TInput value={carpetArea} onChange={setCarpetArea} placeholder="e.g. 650 sqft"/></Field></View>
              <View style={{flex:1}}><Field label="Buildup Area"><TInput value={buildupArea} onChange={setBuildupArea} placeholder="e.g. 780 sqft"/></Field></View>
            </View>
            <Field label="Sanction" required>
              <OptionPicker options={SANCTION_OPTS} value={sanction} onChange={setSanction}/>
            </Field>
            <Field label="Parking" required>
              <OptionPicker options={PARKING_OPTS} value={parking} onChange={setParking}/>
            </Field>
            <Field label="Water Source" required>
              <OptionPicker options={WATER_OPTS} value={water} onChange={setWater}/>
            </Field>
            <Field label="Furnishing">
              <OptionPicker options={FURNISHING_OPTS} value={furnishing} onChange={setFurnishing}/>
            </Field>
          </View>

          {/* ═══ 5 — Building Info ════════════════════════════════════════ */}
          <SectionHeader icon="layers" title="Building Info (Optional)"/>
          <View style={s.section}>
            <View style={s.row2}>
              <View style={{flex:1}}><Field label="Building Area"><TInput value={buildingArea} onChange={setBuildingArea} placeholder="e.g. 2000 sqft"/></Field></View>
              <View style={{flex:1}}><Field label="Total Floors" hint="optional"><TInput value={totalFloors} onChange={setTotalFloors} placeholder="e.g. 12" keyboardType="numeric"/></Field></View>
            </View>
            <View style={s.row2}>
              <View style={{flex:1}}><Field label="Flats on Same Floor"><TInput value={flatsOnFloor} onChange={setFlatsOnFloor} placeholder="e.g. 4" keyboardType="numeric"/></Field></View>
              <View style={{flex:1}}><Field label="Wings"><TInput value={wings} onChange={setWings} placeholder="e.g. A, B, C"/></Field></View>
            </View>
            <View style={s.row2}>
              <View style={{flex:1}}><Field label="Lift"><OptionPicker options={LIFT_OPTS} value={lift} onChange={setLift}/></Field></View>
              <View style={{flex:1}}><Field label="Facing"><OptionPicker options={FACING_OPTS} value={facing} onChange={setFacing}/></Field></View>
            </View>
            <Field label="Amenities">
              <MultiPicker options={AMENITY_OPTIONS} values={amenities} onChange={setAmenities}/>
            </Field>
          </View>

          {/* ═══ 6 — Documents ════════════════════════════════════════════ */}
          <SectionHeader icon="document-text" title="Documents Available"/>
          <View style={s.section}>
            {/* Resale / New toggle */}
            <Field label="Property Category" required>
              <View style={s.docTypeRow}>
                {DOC_TYPES.map(dt=>(
                  <TouchableOpacity
                    key={dt}
                    style={[s.docTypeBtn, docType===dt&&s.docTypeBtnActive]}
                    onPress={()=>{ setDocType(dt); setDocuments([]); }}
                  >
                    <Ionicons
                      name={dt==='Resale'?'swap-horizontal-outline':'sparkles-outline'}
                      size={14}
                      color={docType===dt?colors.white:colors.textSecondary}
                    />
                    <Text style={[s.docTypeText, docType===dt&&s.docTypeTextActive]}>{dt}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Field>
            <Text style={s.subText}>Select all documents the {docType==='Resale'?'seller':'developer'} has available</Text>
            <MultiPicker options={DOCUMENT_OPTIONS_MAP[docType]} values={documents} onChange={setDocuments}/>
          </View>

          {/* ═══ 7 — Contact ══════════════════════════════════════════════ */}
          <SectionHeader icon="person" title="Contact & Links (Optional)"/>
          <View style={s.section}>
            <View style={s.row2}>
              <View style={{flex:1}}><Field label="Owner Name"><TInput value={ownerName} onChange={setOwnerName} placeholder="Owner name"/></Field></View>
              <View style={{flex:1}}><Field label="Owner Phone"><TInput value={ownerPhone} onChange={setOwnerPhone} placeholder="Phone" keyboardType="phone-pad"/></Field></View>
            </View>
            <Field label="Tenant Phone">
              <TInput value={tenantPhone} onChange={setTenantPhone} placeholder="Tenant phone" keyboardType="phone-pad"/>
            </Field>
            <Field label="Google Maps Link">
              <TInput value={gmapsLink} onChange={setGmapsLink} placeholder="https://maps.google.com/..."/>
            </Field>
            <Field label="Notes">
              <TInput value={notes} onChange={setNotes} placeholder="Any additional notes…" multiline onFocus={()=>setTimeout(()=>scrollRef.current?.scrollToEnd({animated:true}),300)}/>
            </Field>
          </View>

          {/* ═══ 8 — Upload Documents ═════════════════════════════════════ */}
          <SectionHeader icon="cloud-upload" title="Upload Documents (Optional)"/>
          <View style={s.section}>
            <PropertyDocumentsUploader
              existing={existingDocs}
              pending={pendingDocs}
              onPendingChange={setPendingDocs}
              onDeleteExisting={isEdit ? handleDeleteExistingDoc : undefined}
              disabled={saving}
            />
          </View>

          {/* Save */}
          <TouchableOpacity style={[s.saveBtn,saving&&s.saveBtnOff]} onPress={handleSave} disabled={saving}>
            {saving
              ?<ActivityIndicator color={colors.white}/>
              :<><Ionicons name={isEdit?'save-outline':'add-circle-outline'} size={20} color={colors.white}/><Text style={s.saveBtnText}>{isEdit?'Update Property':'Add Property'}</Text></>}
          </TouchableOpacity>

        </ScrollView>
      </KeyboardSafeView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  container:    { flex:1, backgroundColor: colors.background },
  navHeader:    { flexDirection:'row', alignItems:'center', paddingHorizontal:spacing.base, paddingVertical:spacing.sm, borderBottomWidth:1, borderBottomColor:colors.border, backgroundColor:colors.white },
  backBtn:      { padding:spacing.xs, marginRight:spacing.sm },
  navTitle:     { flex:1, fontSize:typography.lg, fontWeight:typography.bold, color:colors.textPrimary },
  saveHdrBtn:   { backgroundColor:colors.primary, paddingHorizontal:spacing.md, paddingVertical:spacing.xs, borderRadius:10 },
  saveHdrText:  { color:colors.white, fontWeight:typography.semiBold, fontSize:typography.sm },
  scroll:       { padding:spacing.base, paddingBottom:120 },
  sectionHeader:{ flexDirection:'row', alignItems:'center', gap:spacing.sm, marginTop:spacing.lg, marginBottom:spacing.xs },
  sectionTitle: { fontSize:typography.base, fontWeight:typography.bold, color:colors.textPrimary },
  section:      { backgroundColor:colors.white, borderRadius:16, padding:spacing.base, gap:spacing.sm, elevation:1, shadowColor:'#000', shadowOffset:{width:0,height:1}, shadowOpacity:0.05, shadowRadius:3, borderWidth:1, borderColor:'#F3F4F6' },
  field:        { gap:6 },
  label:        { fontSize:typography.xs, fontWeight:typography.semiBold, color:colors.textSecondary, textTransform:'uppercase', letterSpacing:0.4 },
  labelHint:    { textTransform:'none', letterSpacing:0, color:colors.textLight, fontWeight:'400' },
  input:        { backgroundColor:'#F8F8F8', borderRadius:10, borderWidth:1, borderColor:colors.border, paddingHorizontal:spacing.sm, paddingVertical:10, fontSize:typography.sm, color:colors.textPrimary },
  inputMulti:   { minHeight:80, textAlignVertical:'top' },
  priceRow:     { flexDirection:'row', alignItems:'center', gap:spacing.sm },
  priceBadge:   { backgroundColor:'#ECFDF5', paddingHorizontal:spacing.sm, paddingVertical:8, borderRadius:10, borderWidth:1, borderColor:'#A7F3D0' },
  priceBadgeText:{ fontSize:typography.sm, fontWeight:typography.bold, color:'#059669' },
  row2:         { flexDirection:'row', gap:spacing.sm },
  optionScroll: { marginTop:2 },
  optionRow:    { flexDirection:'row', gap:spacing.xs },
  multiWrap:    { flexDirection:'row', flexWrap:'wrap', gap:spacing.xs },
  chip:         { paddingHorizontal:spacing.sm, paddingVertical:7, borderRadius:20, borderWidth:1.5, borderColor:colors.border, backgroundColor:'#F8F8F8', flexDirection:'row', alignItems:'center', gap:3 },
  chipActive:   { backgroundColor:colors.primary, borderColor:colors.primary },
  chipText:     { fontSize:typography.xs, color:colors.textSecondary, fontWeight:typography.medium },
  chipTextActive:{ color:colors.white, fontWeight:typography.semiBold },
  dropBtn:      { flexDirection:'row', justifyContent:'space-between', alignItems:'center', backgroundColor:'#F8F8F8', borderRadius:10, borderWidth:1, borderColor:colors.border, paddingHorizontal:spacing.sm, paddingVertical:11 },
  dropVal:      { fontSize:typography.sm, color:colors.textPrimary },
  dropPlaceholder:{ fontSize:typography.sm, color:colors.textLight },
  dropList:     { borderWidth:1, borderColor:colors.border, borderRadius:10, backgroundColor:colors.white, marginTop:4, elevation:4, shadowColor:'#000', shadowOffset:{width:0,height:2}, shadowOpacity:0.1, shadowRadius:4 },
  dropItem:     { paddingHorizontal:spacing.base, paddingVertical:11, borderBottomWidth:1, borderBottomColor:'#F5F5F5' },
  dropItemActive:{ backgroundColor:colors.primaryLight||'#E0F2FE' },
  dropItemText: { fontSize:typography.sm, color:colors.textPrimary },
  subText:      { fontSize:typography.xs, color:colors.textLight, marginBottom:4 },
  // Date picker
  dateBtn:      { flexDirection:'row', alignItems:'center', gap:spacing.sm, backgroundColor:'#F8F8F8', borderRadius:10, borderWidth:1, borderColor:colors.border, paddingHorizontal:spacing.sm, paddingVertical:11 },
  dateVal:      { flex:1, fontSize:typography.sm, color:colors.textPrimary },
  datePlaceholder:{ flex:1, fontSize:typography.sm, color:colors.textLight },
  dateDoneBtn:  { alignSelf:'flex-end', marginTop:6, paddingHorizontal:spacing.md, paddingVertical:6, backgroundColor:colors.primary, borderRadius:8 },
  dateDoneText: { color:colors.white, fontSize:typography.sm, fontWeight:typography.semiBold },
  // Document type toggle
  docTypeRow:   { flexDirection:'row', gap:spacing.sm },
  docTypeBtn:   { flex:1, flexDirection:'row', alignItems:'center', justifyContent:'center', gap:6, paddingVertical:10, borderRadius:10, borderWidth:1.5, borderColor:colors.border, backgroundColor:'#F8F8F8' },
  docTypeBtnActive:{ backgroundColor:colors.primary, borderColor:colors.primary },
  docTypeText:  { fontSize:typography.sm, color:colors.textSecondary, fontWeight:typography.medium },
  docTypeTextActive:{ color:colors.white, fontWeight:typography.semiBold },
  saveBtn:      { flexDirection:'row', alignItems:'center', justifyContent:'center', gap:spacing.sm, backgroundColor:colors.primary, borderRadius:16, paddingVertical:16, marginTop:spacing.xl },
  saveBtnOff:   { opacity:0.6 },
  saveBtnText:  { color:colors.white, fontSize:typography.base, fontWeight:typography.bold },
});
