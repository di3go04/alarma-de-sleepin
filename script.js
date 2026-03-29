// Reemplazar íconos genéricos
lucide.createIcons();

// --- Lógica Teachable Machine ---
const URL = "./"; 

let model, webcam, maxPredictions;
let isAwake = true;

// Referencias del DOM
const btnStart = document.getElementById("btn-start");
const webcamWrapper = document.getElementById("webcam-wrapper");
const webcamContainer = document.getElementById("webcam-container");
const initUI = document.getElementById("init-ui");
const statusPanel = document.getElementById("status-panel");
const statusText = document.getElementById("status-text");
const statusIcon = document.getElementById("status-icon");
const beepAudio = document.getElementById("beep-alert");

// Función Helper para transformar Base64 gigante a Buffer de Memoria (Blob)
function b64toBlob(b64Data, contentType='') {
    const sliceSize = 512;
    const byteCharacters = atob(b64Data);
    const byteArrays = [];

    for (let offset = 0; offset < byteCharacters.length; offset += sliceSize) {
        const slice = byteCharacters.slice(offset, offset + sliceSize);
        const byteNumbers = new Array(slice.length);
        for (let i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        byteArrays.push(byteArray);
    }
    return new Blob(byteArrays, {type: contentType});
}

// Al presionar Iniciar Detector
btnStart.addEventListener('click', async () => {
    btnStart.innerText = "Desempaquetando IA...";
    btnStart.classList.add("opacity-50", "cursor-not-allowed");
    btnStart.disabled = true;
    
    // Convertir de Textos Base64 (model_data.js) a Archivos Virtuales ("Archivos RAM")
    try {
        const modelBlob = b64toBlob(tmModelB64, 'application/json');
        const modelFile = new File([modelBlob], "model.json", { type: 'application/json' });

        const metadataBlob = b64toBlob(tmMetadataB64, 'application/json');
        const metadataFile = new File([metadataBlob], "metadata.json", { type: 'application/json' });

        const weightsBlob = b64toBlob(tmWeightsB64, 'application/octet-stream');
        const weightsFile = new File([weightsBlob], "weights.bin", { type: 'application/octet-stream' });
        
        await init(modelFile, weightsFile, metadataFile);
    } catch (e) {
        alert("Fallo desempaquetando el modelo offline: " + e.message);
    }
});

// Función central de inicio
async function init(modelFile, weightsFile, metadataFile) {
    try {
        model = await tmImage.loadFromFiles(modelFile, weightsFile, metadataFile);
        maxPredictions = model.getTotalClasses();

        // Configuración de la webcam Mobile First
        const flip = true; 
        webcam = new tmImage.Webcam(300, 300, flip);

        // Solicitar permisos de cámara
        await webcam.setup({ facingMode: "user" }); 
        await webcam.play();
        window.requestAnimationFrame(loop);

        // Actualizar UI
        initUI.classList.add("hidden"); 
        webcamContainer.classList.remove("hidden");
        webcamContainer.appendChild(webcam.canvas);
        
        statusPanel.classList.remove("hidden");
        statusPanel.classList.add("flex");

        // Set visual inicial neutral
        setNeutralUI();
        
        // Esconder el botón de "Carga" ya que el sistema está corriendo
        btnStart.parentElement.style.display = 'none';

    } catch (error) {
        console.error("Error al cargar TM:", error);
        btnStart.innerText = "Error (Revisa los archivos)";
        btnStart.classList.replace("bg-neon", "bg-red-500");
    }
}

// Bucle de lectura contínua
async function loop() {
    webcam.update();
    await predict();
    window.requestAnimationFrame(loop);
}

// Analizar y definir el estado UI (Abierto / Cerrado)
async function predict() {
    const prediction = await model.predict(webcam.canvas);
    
    // Variables para capturar la probabilidad más alta o buscar por nombre
    let probAbierto = 0;
    let probCerrado = 0;

    for (let i = 0; i < maxPredictions; i++) {
        let name = prediction[i].className.toLowerCase();
        
        if (name.includes("abierto") || name.includes("despierto")) {
            probAbierto = prediction[i].probability;
        } else if (name.includes("cerrado") || name.includes("dormido")) {
            probCerrado = prediction[i].probability;
        }
    }

    // Lógica para decidir el Estado
    // Si la Clase "Cerrado" tiene una probabilidad superior al 80% (0.80)
    if (probCerrado > 0.8) {
        if (isAwake) {
            isAwake = false;
            setAsleepUI();
        }
    } else if (probAbierto > 0.5) {
        // Hysteresis: Si la clase Abierto recupera la fuerza, bajamos la alerta
        if (!isAwake) {
            isAwake = true;
            setAwakeUI();
        }
    }
}

// ----- MANEJO DE ESTADOS DE LA INTERFAZ -----

function setNeutralUI() {
    webcamWrapper.className = "relative bg-darkCard border-4 border-slate-700 rounded-2xl overflow-hidden aspect-square flex items-center justify-center transition-all duration-300";
    statusPanel.className = "absolute -bottom-6 left-1/2 transform -translate-x-1/2 bg-slate-800 border-2 border-slate-600 px-6 py-2 rounded-full flex items-center gap-2 shadow-lg z-30 transition-colors duration-300";
    statusText.innerText = "Calibrando...";
    statusText.className = "text-sm font-bold tracking-widest uppercase text-white";
    statusIcon.setAttribute("data-lucide", "loader");
    lucide.createIcons();
}

function setAwakeUI() {
    // Estado Abierto/Despierto (Borde Verde, No sonido)
    webcamWrapper.className = "relative bg-darkCard border-4 rounded-2xl overflow-hidden aspect-square flex items-center justify-center transition-all duration-300 state-awake";
    
    statusPanel.className = "absolute -bottom-6 left-1/2 transform -translate-x-1/2 bg-green-900 border-2 border-green-500 px-6 py-2 rounded-full flex items-center gap-2 shadow-[0_0_20px_rgba(34,197,94,0.4)] z-30 transition-colors duration-300";
    statusText.innerText = "Sistema Activo";
    statusText.className = "text-sm font-bold tracking-widest uppercase text-green-300";
    
    statusIcon.setAttribute("data-lucide", "check-circle");
    statusIcon.className = "w-5 h-5 text-green-400";
    lucide.createIcons();
    
    // Pausar Sonido de Alarma
    beepAudio.pause();
    beepAudio.currentTime = 0;
}

function setAsleepUI() {
    // Estado Cerrado/Dormido (Borde Rojo Parpadeante, Sonido Beep)
    webcamWrapper.className = "relative bg-darkCard border-4 rounded-2xl overflow-hidden aspect-square flex items-center justify-center transition-all duration-300 state-asleep";
    
    statusPanel.className = "absolute -bottom-6 left-1/2 transform -translate-x-1/2 bg-red-900 border-2 border-red-500 px-6 py-2 rounded-full flex items-center gap-2 shadow-[0_0_20px_rgba(239,68,68,1)] z-30 transition-colors duration-300";
    statusText.innerText = "¡DESPIERTA!";
    statusText.className = "text-sm font-extrabold tracking-widest uppercase text-white";
    
    statusIcon.setAttribute("data-lucide", "alert-triangle");
    statusIcon.className = "w-5 h-5 text-red-400";
    lucide.createIcons();
    
    // Reproducir Sonido de Alarma
    beepAudio.play().catch(e => console.log("Acepta los permisos de sonido para activar la alarma."));
}
