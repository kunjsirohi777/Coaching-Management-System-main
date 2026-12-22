import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Tabs, Tab, Paper, Typography, Button, TextField, Grid, MenuItem,
  Table, TableHead, TableRow, TableCell, TableBody, Chip, LinearProgress,
  IconButton, Alert, Divider, Stack, Card, CardContent,
} from '@mui/material';
import {
  Groups, SwapHoriz, Badge, UploadFile, FolderOpen,
  Add, Delete, Download, Print, QrCode2,
} from '@mui/icons-material';
import toast from 'react-hot-toast';
import instance from '../../apis/apiRequest';

const parseCSV = (text) => {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return { headers: [], rows: [] };
  const splitLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = splitLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = vals[idx] || ''; });
    return obj;
  });
  return { headers, rows };
};

const TARGET_FIELDS = [
  { key: 'studentname', label: 'Student Name *' },
  { key: 'email', label: 'Email *' },
  { key: 'phoneNumber', label: 'Phone (10 digits) *' },
  { key: 'studentId', label: 'Student ID (8 chars)' },
  { key: 'gender', label: 'Gender' },
  { key: 'highestQualification', label: 'Qualification' },
  { key: 'selectCourse', label: 'Course' },
  { key: 'address', label: 'Address' },
];

export default function StudentBatchHub() {
  const [tab, setTab] = useState(0);
  const [students, setStudents] = useState([]);
  const [batches, setBatches] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  // Batch form
  const [batchForm, setBatchForm] = useState({ name: '', courseName: '', schedule: '', capacity: 30 });

  // Enroll & Transfer form
  const [enrollForm, setEnrollForm] = useState({ studentId: '', batchId: '' });
  const [transferForm, setTransferForm] = useState({ enrollmentId: '', targetBatchId: '', reason: '' });

  // ID Card
  const [idCardStudentId, setIdCardStudentId] = useState('');
  const [idCardData, setIdCardData] = useState(null);

  // CSV Import
  const [csvHeaders, setCsvHeaders] = useState([]);
  const [csvRawRows, setCsvRawRows] = useState([]);
  const [csvMapping, setCsvMapping] = useState({});
  const [importResult, setImportResult] = useState(null);

  // Document Vault
  const [docForm, setDocForm] = useState({ studentId: '', title: '', category: 'marksheet' });
  const [docFile, setDocFile] = useState(null);

  const loadAll = useCallback(async () => {
    setErrorMsg('');
    try {
      const [bRes, eRes, dRes] = await Promise.allSettled([
        instance.get('/batch'),
        instance.get('/batch/enrollments'),
        instance.get('/vault/documents'),
      ]);
      if (bRes.status === 'fulfilled') setBatches(bRes.value.data?.data || []);
      if (eRes.status === 'fulfilled') setEnrollments(eRes.value.data?.data || []);
      if (dRes.status === 'fulfilled') setDocuments(dRes.value.data?.data || []);

      // Load students list (staff endpoint; falls back to self profile for students)
      try {
        const sRes = await instance.get('/student/');
        const list = sRes.data?.data?.students || sRes.data?.data || [];
        if (Array.isArray(list) && list.length > 0) {
          setStudents(list);
          return;
        }
      } catch (_) {
        // Fallback for non-staff user
      }
      const pRes = await instance.get('/student/profile');
      if (pRes.data?.data) setStudents([pRes.data.data]);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to load hub data');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // --- Handlers: Batches ---
  const handleCreateBatch = async (e) => {
    e.preventDefault();
    try {
      await instance.post('/batch', batchForm);
      toast.success('Batch created');
      setBatchForm({ name: '', courseName: '', schedule: '', capacity: 30 });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create batch');
    }
  };

  // --- Handlers: Enroll / Transfer ---
  const handleEnroll = async (e) => {
    e.preventDefault();
    try {
      await instance.post('/batch/enroll', enrollForm);
      toast.success('Student enrolled in batch');
      setEnrollForm({ studentId: '', batchId: '' });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Enrollment failed');
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    try {
      await instance.post('/batch/transfer', transferForm);
      toast.success('Student transferred; history preserved');
      setTransferForm({ enrollmentId: '', targetBatchId: '', reason: '' });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Transfer failed');
    }
  };

  // --- Handlers: Digital ID Card ---
  const handleGenerateIdCard = async () => {
    if (!idCardStudentId) return toast.error('Select a student first');
    try {
      const res = await instance.get(`/vault/id-card/${idCardStudentId}`);
      setIdCardData(res.data?.data || null);
      toast.success('Digital ID card ready');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not generate ID card');
    }
  };

  // --- Handlers: CSV Import ---
  const handleCsvFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const { headers, rows } = parseCSV(String(ev.target.result || ''));
      setCsvHeaders(headers);
      setCsvRawRows(rows);
      setImportResult(null);
      const autoMap = {};
      TARGET_FIELDS.forEach((f) => {
        const match = headers.find((h) => h.toLowerCase().replace(/[^a-z]/g, '') === f.key.toLowerCase());
        if (match) autoMap[f.key] = match;
      });
      setCsvMapping(autoMap);
    };
    reader.readAsText(file);
  };

  const handleRunImport = async () => {
    const mappedRows = csvRawRows.map((raw) => {
      const obj = {};
      TARGET_FIELDS.forEach((f) => {
        if (csvMapping[f.key]) obj[f.key] = raw[csvMapping[f.key]];
      });
      return obj;
    });
    try {
      const res = await instance.post('/vault/import-students', { rows: mappedRows });
      setImportResult(res.data?.data);
      toast.success(res.data?.message || 'Import complete');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'CSV import failed');
    }
  };

  // --- Handlers: Document Vault ---
  const handleUploadDoc = async (e) => {
    e.preventDefault();
    if (!docFile || !docForm.studentId || !docForm.title) {
      return toast.error('Select student, title, and file');
    }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        await instance.post('/vault/documents', {
          ...docForm,
          fileName: docFile.name,
          mimeType: docFile.type || 'application/octet-stream',
          base64Data: ev.target.result,
        });
        toast.success('Document uploaded to vault');
        setDocForm({ studentId: '', title: '', category: 'marksheet' });
        setDocFile(null);
        loadAll();
      } catch (err) {
        toast.error(err.response?.data?.message || 'Upload failed');
      }
    };
    reader.readAsDataURL(docFile);
  };

  const handleDownloadDoc = async (doc) => {
    try {
      const res = await instance.get(`/vault/documents/${doc._id}`);
      const link = document.createElement('a');
      link.href = res.data.data.base64Data;
      link.download = doc.originalName;
      link.click();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Download failed');
    }
  };

  const handleDeleteDoc = async (id) => {
    try {
      await instance.delete(`/vault/documents/${id}`);
      toast.success('Document deleted');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Delete failed');
    }
  };

  const activeEnrollments = enrollments.filter((e) => e.status === 'active');

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Typography variant="h4" fontWeight={500} gutterBottom>
        Student & Batch Hub
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Digital ID cards, multi-batch enrollment, capacity limits, transfers, bulk CSV import, and document vault.
      </Typography>

      {errorMsg && <Alert severity="warning" sx={{ mb: 2 }}>{errorMsg}</Alert>}

      <Paper sx={{ mb: 3, p: 0.75, borderRadius: 999, display: 'inline-flex', maxWidth: '100%', overflowX: 'auto' }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
          <Tab icon={<Groups fontSize="small" />} iconPosition="start" label="Batches & Capacity" />
          <Tab icon={<SwapHoriz fontSize="small" />} iconPosition="start" label="Enroll & Transfer" />
          <Tab icon={<Badge fontSize="small" />} iconPosition="start" label="Digital ID Cards" />
          <Tab icon={<UploadFile fontSize="small" />} iconPosition="start" label="CSV Import" />
          <Tab icon={<FolderOpen fontSize="small" />} iconPosition="start" label="Document Vault" />
        </Tabs>
      </Paper>

      {/* TAB 0: BATCHES & CAPACITY */}
      {tab === 0 && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3, borderRadius: 4 }}>
              <Typography variant="h6" sx={{ mb: 2 }}>Create Batch</Typography>
              <form onSubmit={handleCreateBatch}>
                <Stack spacing={2}>
                  <TextField label="Batch Name" size="small" required value={batchForm.name} onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })} />
                  <TextField label="Course Name" size="small" value={batchForm.courseName} onChange={(e) => setBatchForm({ ...batchForm, courseName: e.target.value })} />
                  <TextField label="Schedule (e.g. Mon-Fri 6 PM)" size="small" value={batchForm.schedule} onChange={(e) => setBatchForm({ ...batchForm, schedule: e.target.value })} />
                  <TextField label="Max Capacity" type="number" size="small" required inputProps={{ min: 1 }} value={batchForm.capacity} onChange={(e) => setBatchForm({ ...batchForm, capacity: e.target.value })} />
                  <Button type="submit" variant="contained" startIcon={<Add />}>Create Batch</Button>
                </Stack>
              </form>
            </Paper>
          </Grid>
          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 3, borderRadius: 4 }}>
              <Typography variant="h6" sx={{ mb: 2 }}>Active Batches ({batches.length})</Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Batch</TableCell>
                    <TableCell>Course / Schedule</TableCell>
                    <TableCell>Capacity</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {batches.map((b) => {
                    const pct = Math.min(100, Math.round(((b.enrolledCount || 0) / Math.max(1, b.capacity)) * 100));
                    return (
                      <TableRow key={b._id}>
                        <TableCell>{b.name}</TableCell>
                        <TableCell>{b.courseName || '—'}<br /><Typography variant="caption" color="text.secondary">{b.schedule}</Typography></TableCell>
                        <TableCell sx={{ minWidth: 140 }}>
                          <Typography variant="caption">{b.enrolledCount || 0} / {b.capacity} seats</Typography>
                          <LinearProgress variant="determinate" value={pct} sx={{ mt: 0.5, borderRadius: 999 }} />
                        </TableCell>
                        <TableCell><Chip size="small" label={pct >= 100 ? 'Full' : b.status} color={pct >= 100 ? 'error' : 'default'} /></TableCell>
                      </TableRow>
                    );
                  })}
                  {batches.length === 0 && (
                    <TableRow><TableCell colSpan={4} align="center">No batches yet. Create one to start enrolling students.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </Paper>
          </Grid>
        </Grid>
      )}

      {/* TAB 1: ENROLLMENTS & TRANSFERS */}
      {tab === 1 && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3, borderRadius: 4 }}>
              <Typography variant="h6" sx={{ mb: 2 }}>Enroll Student in Batch</Typography>
              <form onSubmit={handleEnroll}>
                <Stack spacing={2}>
                  <TextField select label="Student" size="small" required value={enrollForm.studentId} onChange={(e) => setEnrollForm({ ...enrollForm, studentId: e.target.value })}>
                    {students.map((s) => <MenuItem key={s._id} value={s._id}>{s.studentname} ({s.email})</MenuItem>)}
                  </TextField>
                  <TextField select label="Batch" size="small" required value={enrollForm.batchId} onChange={(e) => setEnrollForm({ ...enrollForm, batchId: e.target.value })}>
                    {batches.map((b) => <MenuItem key={b._id} value={b._id}>{b.name} — {b.enrolledCount || 0}/{b.capacity}</MenuItem>)}
                  </TextField>
                  <Button type="submit" variant="contained">Enroll Student</Button>
                </Stack>
              </form>
            </Paper>
          </Grid>
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3, borderRadius: 4 }}>
              <Typography variant="h6" sx={{ mb: 2 }}>Transfer Student Between Batches</Typography>
              <form onSubmit={handleTransfer}>
                <Stack spacing={2}>
                  <TextField select label="Active Enrollment" size="small" required value={transferForm.enrollmentId} onChange={(e) => setTransferForm({ ...transferForm, enrollmentId: e.target.value })}>
                    {activeEnrollments.map((en) => <MenuItem key={en._id} value={en._id}>{en.studentName} — {en.batchName}</MenuItem>)}
                  </TextField>
                  <TextField select label="Target Batch" size="small" required value={transferForm.targetBatchId} onChange={(e) => setTransferForm({ ...transferForm, targetBatchId: e.target.value })}>
                    {batches.map((b) => <MenuItem key={b._id} value={b._id}>{b.name} — {b.enrolledCount || 0}/{b.capacity}</MenuItem>)}
                  </TextField>
                  <TextField label="Reason / Note" size="small" value={transferForm.reason} onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })} />
                  <Button type="submit" variant="contained" startIcon={<SwapHoriz />}>Transfer</Button>
                </Stack>
              </form>
            </Paper>
          </Grid>
          <Grid item xs={12}>
            <Paper sx={{ p: 3, borderRadius: 4 }}>
              <Typography variant="h6" sx={{ mb: 2 }}>Enrollment & Transfer History ({enrollments.length})</Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Student</TableCell>
                    <TableCell>Batch</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>History Events</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {enrollments.map((en) => (
                    <TableRow key={en._id}>
                      <TableCell>{en.studentName}</TableCell>
                      <TableCell>{en.batchName}</TableCell>
                      <TableCell><Chip size="small" label={en.status} color={en.status === 'active' ? 'success' : 'default'} /></TableCell>
                      <TableCell>{(en.history || []).map((h, i) => `${h.action} (${new Date(h.timestamp).toLocaleDateString()})`).join(' → ')}</TableCell>
                    </TableRow>
                  ))}
                  {enrollments.length === 0 && (
                    <TableRow><TableCell colSpan={4} align="center">No enrollment records yet.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </Paper>
          </Grid>
        </Grid>
      )}

      {/* TAB 2: DIGITAL ID CARDS */}
      {tab === 2 && (
        <Paper sx={{ p: 3, borderRadius: 4, maxWidth: 560 }}>
          <Typography variant="h6" sx={{ mb: 2 }}>Generate Digital ID Card</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3 }}>
            <TextField select fullWidth size="small" label="Select Student" value={idCardStudentId} onChange={(e) => setIdCardStudentId(e.target.value)}>
              {students.map((s) => <MenuItem key={s._id} value={s._id}>{s.studentname} ({s.studentId})</MenuItem>)}
            </TextField>
            <Button variant="contained" startIcon={<QrCode2 />} onClick={handleGenerateIdCard} sx={{ whiteSpace: 'nowrap' }}>
              Generate
            </Button>
          </Stack>
          {idCardData && (
            <Card sx={{ p: 2, borderRadius: 4 }}>
              <CardContent>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems="center">
                  <Box component="img" src={idCardData.qrCodeDataUrl} alt="Student QR Code" sx={{ width: 150, height: 150, borderRadius: 3 }} />
                  <Box>
                    <Typography variant="overline" color="primary.main">Coaching Digital ID</Typography>
                    <Typography variant="h5">{idCardData.student.studentname}</Typography>
                    <Typography variant="body2" color="text.secondary">ID: {idCardData.student.studentId}</Typography>
                    <Typography variant="body2" color="text.secondary">Email: {idCardData.student.email}</Typography>
                    <Typography variant="body2" color="text.secondary">Course: {idCardData.student.selectCourse || '—'}</Typography>
                    {idCardData.batches?.length > 0 && (
                      <Typography variant="body2" color="text.secondary">Batches: {idCardData.batches.join(', ')}</Typography>
                    )}
                    <Button size="small" startIcon={<Print />} sx={{ mt: 2 }} onClick={() => window.print()}>Print ID Card</Button>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          )}
        </Paper>
      )}

      {/* TAB 3: BULK CSV IMPORT */}
      {tab === 3 && (
        <Paper sx={{ p: 3, borderRadius: 4 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>Bulk CSV Student Import</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Upload a CSV file, map columns to student fields, validate duplicates, and import.
          </Typography>
          <Button variant="outlined" component="label" startIcon={<UploadFile />} sx={{ mb: 3 }}>
            Choose CSV File
            <input type="file" accept=".csv,text/csv" hidden onChange={handleCsvFile} />
          </Button>
          {csvHeaders.length > 0 && (
            <>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Column Mapping ({csvRawRows.length} rows detected)</Typography>
              <Grid container spacing={2} sx={{ mb: 2 }}>
                {TARGET_FIELDS.map((f) => (
                  <Grid item xs={12} sm={6} md={3} key={f.key}>
                    <TextField
                      select fullWidth size="small" label={f.label}
                      value={csvMapping[f.key] || ''}
                      onChange={(e) => setCsvMapping({ ...csvMapping, [f.key]: e.target.value })}
                    >
                      <MenuItem value=""><em>— Ignore —</em></MenuItem>
                      {csvHeaders.map((h) => <MenuItem key={h} value={h}>{h}</MenuItem>)}
                    </TextField>
                  </Grid>
                ))}
              </Grid>
              <Button variant="contained" onClick={handleRunImport}>Import {csvRawRows.length} Rows</Button>
            </>
          )}
          {importResult && (
            <Box sx={{ mt: 3 }}>
              <Divider sx={{ mb: 2 }} />
              <Alert severity={importResult.errorCount > 0 ? 'warning' : 'success'} sx={{ mb: 2 }}>
                Imported: {importResult.importedCount} | Errors: {importResult.errorCount}
              </Alert>
              {importResult.errors?.length > 0 && (
                <Table size="small">
                  <TableHead><TableRow><TableCell>Row</TableCell><TableCell>Email</TableCell><TableCell>Error</TableCell></TableRow></TableHead>
                  <TableBody>
                    {importResult.errors.map((err, i) => (
                      <TableRow key={i}><TableCell>{err.row}</TableCell><TableCell>{err.email || '—'}</TableCell><TableCell>{err.error}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Box>
          )}
        </Paper>
      )}

      {/* TAB 4: DOCUMENT VAULT */}
      {tab === 4 && (
        <Grid container spacing={3}>
          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3, borderRadius: 4 }}>
              <Typography variant="h6" sx={{ mb: 2 }}>Upload Document</Typography>
              <form onSubmit={handleUploadDoc}>
                <Stack spacing={2}>
                  <TextField select size="small" label="Student" required value={docForm.studentId} onChange={(e) => setDocForm({ ...docForm, studentId: e.target.value })}>
                    {students.map((s) => <MenuItem key={s._id} value={s._id}>{s.studentname}</MenuItem>)}
                  </TextField>
                  <TextField size="small" label="Document Title" required value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} />
                  <TextField select size="small" label="Category" value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value })}>
                    <MenuItem value="marksheet">Marksheet</MenuItem>
                    <MenuItem value="id_proof">ID Proof</MenuItem>
                    <MenuItem value="certificate">Certificate</MenuItem>
                    <MenuItem value="other">Other</MenuItem>
                  </TextField>
                  <Button variant="outlined" component="label">
                    {docFile ? docFile.name : 'Choose File (max 5MB)'}
                    <input type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.txt" onChange={(e) => setDocFile(e.target.files?.[0] || null)} />
                  </Button>
                  <Button type="submit" variant="contained">Upload to Vault</Button>
                </Stack>
              </form>
            </Paper>
          </Grid>
          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 3, borderRadius: 4 }}>
              <Typography variant="h6" sx={{ mb: 2 }}>Vault Documents ({documents.length})</Typography>
              <Table size="small">
                <TableHead>
                  <TableRow><TableCell>Title</TableCell><TableCell>Student</TableCell><TableCell>Category</TableCell><TableCell>Actions</TableCell></TableRow>
                </TableHead>
                <TableBody>
                  {documents.map((d) => (
                    <TableRow key={d._id}>
                      <TableCell>{d.title}<br /><Typography variant="caption" color="text.secondary">{d.originalName}</Typography></TableCell>
                      <TableCell>{d.studentName}</TableCell>
                      <TableCell><Chip size="small" label={d.category} /></TableCell>
                      <TableCell>
                        <IconButton size="small" aria-label="Download document" onClick={() => handleDownloadDoc(d)}><Download fontSize="small" /></IconButton>
                        <IconButton size="small" aria-label="Delete document" onClick={() => handleDeleteDoc(d._id)}><Delete fontSize="small" /></IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                  {documents.length === 0 && (
                    <TableRow><TableCell colSpan={4} align="center">No documents uploaded yet.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </Paper>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}
