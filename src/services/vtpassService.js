const axios = require('axios');
require('dotenv').config();

const VTPASS_BASE_URL = 'https://sandbox.vtpass.com/api';

// Used for fetching plans (GET)
const getHeaders = () => {
    return {
        'api-key': process.env.VTPASS_API_KEY,
        'public-key': process.env.VTPASS_PUBLIC_KEY,
        'Content-Type': 'application/json'
    };
};

// Used for buying data (POST)
const postHeaders = () => {
    return {
        'api-key': process.env.VTPASS_API_KEY,
        'secret-key': process.env.VTPASS_SECRET_KEY,
        'Content-Type': 'application/json'
    };
};

// Function to fetch plans from VTpass
const fetchPlans = async (serviceID) => {
    const response = await axios.get(
        `${VTPASS_BASE_URL}/service-variations?serviceID=${serviceID}`,
        { headers: getHeaders() }
    );
    return response.data;
};

// Function to buy data from VTpass
const buyData = async (payload) => {
    const response = await axios.post(
        `${VTPASS_BASE_URL}/pay`,
        payload,
        { headers: postHeaders() }
    );

    // VTpass returns HTTP 200 even on failures. We must check the code!
    if (response.data.code !== "000") {
        throw new Error(response.data.response_description || "VTpass Error");
    }

    return response.data;
};

module.exports = { fetchPlans, buyData }; // <-- ADD THIS BACK